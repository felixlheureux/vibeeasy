import { describe, it, expect } from "vitest";
import { env, runInDurableObject } from "cloudflare:test";
import { GenerationFenceManager } from "../../src/fence.js";
import { StaleGenerationError, GenerationConflictError } from "../../src/types.js";

describe("GenerationFenceManager in real DO SQLite storage", () => {
  it("manages crash-safe state machine and durable process identity", async () => {
    const previewId = "prv_0191ebc6_445a_7981_9fbf_123456789abc";
    const id = env.Sandbox.idFromName(previewId);
    const stub = env.Sandbox.get(id);

    await runInDurableObject(stub, async (_instance, state) => {
      const fenceManager = new GenerationFenceManager(state.storage);

      // 1. Initial evaluation advances fence to 'applying'
      const res1 = fenceManager.evaluateFence(
        previewId,
        1,
        "start",
        "cmd=start:rev=rev_1:digest=sha256:111",
        "prvtok_test_1"
      );
      expect(res1.action).toBe("proceed");
      expect(res1.fence.accepted_generation).toBe(1);
      expect(res1.fence.command_state).toBe("applying");

      // 2. Mark completed mutation as 'applied' with dev_process_id
      const appliedFence = fenceManager.markApplied(
        previewId, 1, "cmd=start:rev=rev_1:digest=sha256:111",
        "rev_1",
        "proc_dev_101",
        "https://preview.vibeeasy.dev/p/prvtok_test_1",
        "ready"
      );
      expect(appliedFence.command_state).toBe("applied");
      expect(appliedFence.dev_process_id).toBe("proc_dev_101");
      expect(appliedFence.dev_process_revision_id).toBe("rev_1");
      expect(appliedFence.status).toBe("ready");

      // 3. Stale generation (< 1) throws StaleGenerationError
      expect(() =>
        fenceManager.evaluateFence(
          previewId,
          0,
          "start",
          "cmd=start:rev=rev_1:digest=sha256:111",
          "prvtok_test_1"
        )
      ).toThrow(StaleGenerationError);

      // 4. Equal generation (1) with same fingerprint returns idempotent replay
      const replayRes = fenceManager.evaluateFence(
        previewId,
        1,
        "start",
        "cmd=start:rev=rev_1:digest=sha256:111",
        "prvtok_test_1"
      );
      expect(replayRes.action).toBe("idempotent_replay");
      expect(replayRes.fence.current_revision_id).toBe("rev_1");
      expect(replayRes.fence.dev_process_id).toBe("proc_dev_101");

      // 5. Equal generation (1) with conflicting fingerprint throws GenerationConflictError
      expect(() =>
        fenceManager.evaluateFence(
          previewId,
          1,
          "start",
          "cmd=start:rev=rev_2:digest=sha256:222",
          "prvtok_test_1"
        )
      ).toThrow(GenerationConflictError);

      // 6. Strictly greater generation (2) advances fence to 'applying'
      const advanceRes = fenceManager.evaluateFence(
        previewId,
        2,
        "sync",
        "cmd=sync:rev=rev_2:digest=sha256:222",
        "prvtok_test_1"
      );
      expect(advanceRes.action).toBe("proceed");
      expect(advanceRes.fence.accepted_generation).toBe(2);
      expect(advanceRes.fence.command_state).toBe("applying");

      // 7. Interrupted command retry at same generation returns reconcile_and_finish
      const interruptedRes = fenceManager.evaluateFence(
        previewId,
        2,
        "sync",
        "cmd=sync:rev=rev_2:digest=sha256:222",
        "prvtok_test_1"
      );
      expect(interruptedRes.action).toBe("reconcile_and_finish");

      // 8. Terminal failure records 'terminal_failed' state
      const failedFence = fenceManager.markFailed(
        previewId, 2, "cmd=sync:rev=rev_2:digest=sha256:222",
        "INSTALL_FAILED",
        "missing package lockfile"
      );
      expect(failedFence.command_state).toBe("terminal_failed");
      expect(failedFence.error_code).toBe("INSTALL_FAILED");

      // 9. Retry of terminal failure returns stored failure
      const terminalRetryRes = fenceManager.evaluateFence(
        previewId,
        2,
        "sync",
        "cmd=sync:rev=rev_2:digest=sha256:222",
        "prvtok_test_1"
      );
      expect(terminalRetryRes.action).toBe("terminal_failed");
      expect(terminalRetryRes.fence.error_code).toBe("INSTALL_FAILED");
    });
  });
});
