import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { withWorkspaceMutation } from "../../../src/ide/workspace-admission-client.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";

const deadline = () => Date.now() + 30_000;
const command = (argv: [string, ...string[]], until = deadline()) => ({
  argv,
  cwd: "/workspace",
  env: executionEnvironment(),
  deadlineMs: until,
  maxOutputBytes: 4096,
});
const destroy = async (id: string) =>
  env.PROJECT_SANDBOX.getByName(id).destroyCompute({
    purpose: "owned_test_reset",
    correlationId: crypto.randomUUID(),
  });

it("releases invalid native path and settled nonzero command for the next mutation", async () => {
  const id = newUuidV7();
  const stub = env.PROJECT_SANDBOX.getByName(id);
  try {
    await expect(
      withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () =>
        getProjectSandbox(env, id).readSource(
          "/workspace/outside-project",
          1024,
          deadline(),
        ),
      ),
    ).rejects.toThrow("Invalid source path");
    await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
      await getProjectSandbox(env, id).mkdir("/workspace/project", deadline());
    });
    const failed = await withWorkspaceMutation(
      env.PROJECT_SANDBOX,
      id,
      async () =>
        getProjectSandbox(env, id).runCommand(command(["sh", "-c", "exit 7"])),
      undefined,
      "exec",
    );
    expect(failed).toMatchObject({
      kind: "result",
      exit_code: 7,
      execution_outcome: "completed",
      local_activity: "settled",
    });
    await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
      await getProjectSandbox(env, id).writeSource(
        "/workspace/project/after-failure",
        new TextEncoder().encode("kept"),
        deadline(),
      );
    });
    expect(await stub.inspectDestruction()).toBeNull();
  } finally {
    await destroy(id);
  }
});

it(
  "keeps external command outcome unknown while releasing a proven settled local writer",
  async () => {
    const id = newUuidV7();
    const stub = env.PROJECT_SANDBOX.getByName(id);
    try {
      await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
        const owned = getProjectSandbox(env, id);
        await owned.mkdir("/workspace/project", deadline());
        await owned.ensureCompute();
      });
      const timed = await withWorkspaceMutation(
        env.PROJECT_SANDBOX,
        id,
        async () =>
          getProjectSandbox(env, id).runCommand(
            command(["sh", "-c", "sleep 20"], Date.now() + 12_000),
          ),
        undefined,
        "exec",
      );
      expect(timed).toMatchObject({
        kind: "result",
        execution_outcome: "unknown",
        local_activity: "settled",
      });
      await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
        await getProjectSandbox(env, id).writeSource(
          "/workspace/project/after-timeout",
          new TextEncoder().encode("partial source retained"),
          deadline(),
        );
      });
      expect(await stub.inspectDestruction()).toBeNull();
    } finally {
      await destroy(id);
    }
  },
  DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
);

it(
  "blocks a live native writer, then permits mutation after exact cancellation settlement",
  async () => {
    const id = newUuidV7();
    const stub = env.PROJECT_SANDBOX.getByName(id);
    const owner = await stub.claimWorkspaceMutation("exec");
    if (owner.status !== "admitted") throw new Error("owner missing");
    const executionId = crypto.randomUUID();
    try {
      const started = await stub.perform(owner.owner.token, "startCommand", [
        command(["sh", "-c", "sleep 20"], Date.now() + 30_000),
        executionId,
      ]);
      expect(started).toMatchObject({ executionId });
      expect(await stub.claimWorkspaceMutation()).toMatchObject({
        status: "busy",
        owner: { token: owner.owner.token, executionId },
      });
      const cancelled = await stub.cancelCommand(
        executionId,
        { stdoutCursor: 0, stderrCursor: 0 },
        deadline(),
      );
      expect(cancelled.activity).toBe("settled");
      const next = await stub.claimWorkspaceMutation();
      expect(next.status).toBe("admitted");
      if (next.status !== "admitted") throw new Error("writer still fenced");
      expect(
        await stub.releaseWorkspaceMutation(next.owner.token, next.owner.epoch),
      ).toBe(true);
    } finally {
      await destroy(id);
    }
  },
  DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
);
