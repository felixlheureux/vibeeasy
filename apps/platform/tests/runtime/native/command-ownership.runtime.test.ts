import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { expect, inject, it } from "vitest";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

it.each(["nonzero", "timeout", "cancel", "late_launch"])(
  "preserves source and settles escaped writers after %s, without replay across caller loss",
  async (mode) => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    const script = inject("namespaceOwnershipProof");
    const fixture = "/workspace/project/namespace-fixture.mjs";
    let config = {
      execution: crypto.randomUUID(),
      generation: crypto.randomUUID(),
      mode: mode === "nonzero" ? "nonzero" : "live",
      timeoutMs: mode === "timeout" ? 1500 : 20000,
      deferLaunch: mode === "late_launch",
      fixture,
    };
    const invoke = async (action: string, selected = config) => {
      const result = await stub.runCommand({
        argv: [
          "node",
          "--input-type=module",
          "-e",
          script,
          "--",
          `proof:${action}`,
          JSON.stringify(selected),
        ],
        cwd: "/workspace/project",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10000,
        maxOutputBytes: 4096,
      });
      expect(result).toMatchObject({
        kind: "result",
        exit_code: 0,
        execution_outcome: "completed",
      });
      if (result.kind !== "result") throw Error("Proof helper did not start");
      expect(result.exit_code, result.stderr).toBe(0);
      return JSON.parse(result.stdout);
    };
    let admitted = false;
    let primary: unknown;
    try {
      await stub.mkdir("/workspace/project");
      await stub.holdWork(nativeLeaseToken(id), Date.now() + 60000);
      const generation = await stub.inspectGeneration(Date.now() + 5000);
      if (!generation) throw Error("Missing physical generation");
      config.generation = generation;
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          await state.storage.put("ownership-proof-execution", config);
        },
      );
      await stub.writeFile(
        fixture,
        new TextEncoder().encode(script),
        Date.now() + 10000,
      );
      admitted = true;
      // Lose the actual launch reply at the caller, then inspect/retry the same
      // server-owned identity. No argv-based deduplication or execution replay.
      await expect(
        invoke("start").then(() => {
          throw Error("lost launch reply");
        }),
      ).rejects.toThrow("lost launch reply");
      expect(await invoke("start")).toMatchObject({ created: false });
      if (mode === "cancel" || mode === "late_launch") {
        let before = await invoke("inspect");
        const readyBy = Date.now() + 5000;
        while (
          mode === "cancel" &&
          !before.escapedReady &&
          Date.now() < readyBy
        )
          before = await invoke("inspect");
        if (mode === "cancel") expect(before.escapedReady).toBe(true);
        expect(before.activity).toBe("active");
        await evictDurableObject(rawNativeSandbox(stub));
        const recovered = await runInDurableObject(
          rawNativeSandbox(stub),
          async (_instance, state) =>
            state.storage.get<typeof config>("ownership-proof-execution"),
        );
        expect(recovered).toEqual(config);
        if (!recovered) throw Error("Durable execution identity lost");
        config = recovered;
        const after = await invoke("inspect");
        expect(after.namespaceInode).toBe(before.namespaceInode);
        expect(after.activity).toBe("active");
        await invoke("cancel");
        if (mode === "late_launch") await invoke("go");
      }
      let state = await invoke("inspect");
      const deadline = Date.now() + 5000;
      while (state.activity !== "settled" && Date.now() < deadline)
        state = await invoke("inspect");
      expect(state).toMatchObject({ activity: "settled", empty: true });
      expect(state.terminal).toMatchObject({
        reason:
          mode === "nonzero"
            ? "exited"
            : mode === "timeout"
              ? "timed_out"
              : "cancelled",
      });
      if (mode === "nonzero") expect(state.terminal.exitCode).toBe(7);
      if (mode === "late_launch") expect(state.starts).toBe("");
      else
        expect(state).toMatchObject({
          starts: "1",
          partial: "partial source survives",
          denied: true,
          escapedReady: true,
        });
      await expect(
        invoke("inspect").then(() => {
          throw Error("lost finish reply");
        }),
      ).rejects.toThrow("lost finish reply");
      expect(await invoke("inspect")).toEqual(state);
      // A new namespace reuses PID 1; cancelling the pinned old identity cannot
      // reach that successor. No check-then-kill of a numeric host PID exists.
      const next = {
        ...config,
        execution: crypto.randomUUID(),
        mode: "live",
        deferLaunch: false,
        timeoutMs: 20000,
      };
      let successorFailure: unknown;
      try {
        const successor = await invoke("start", next);
        expect(successor.namespaceInode).not.toBe(state.namespaceInode);
        await invoke("cancel");
        expect(await invoke("inspect", next)).toMatchObject({
          activity: "active",
        });
        await expect(
          invoke("cancel", { ...next, generation: crypto.randomUUID() }),
        ).rejects.toThrow();
        expect(await invoke("inspect", next)).toMatchObject({
          activity: "active",
        });
      } catch (error) {
        successorFailure = error;
      }
      try {
        expect(await invoke("cleanup", next)).toEqual({ cleaned: true });
      } catch (cleanup) {
        throw new AggregateError(
          successorFailure ? [successorFailure, cleanup] : [cleanup],
          "Successor fixture cleanup failed",
        );
      }
      if (successorFailure) throw successorFailure;
      // Connected native continuation preserves partial bytes and permits an
      // exact edit followed by a fresh command without physical replacement.
      const path = `/workspace/project/.namespace-proof-${config.execution}/partial`;
      if (mode !== "late_launch") {
        const bytes = await stub.readSource(path, 256, Date.now() + 5000);
        if (!bytes) throw Error("Partial source missing");
        expect(new TextDecoder().decode(bytes)).toBe("partial source survives");
        await stub.writeSource(
          path,
          new TextEncoder().encode("repaired source"),
          Date.now() + 5000,
        );
        const verify = await stub.runCommand({
          argv: ["cat", path],
          cwd: "/workspace/project",
          env: executionEnvironment(),
          deadlineMs: Date.now() + 5000,
          maxOutputBytes: 256,
        });
        expect(verify).toMatchObject({
          stdout: "repaired source",
          exit_code: 0,
          execution_outcome: "completed",
        });
      }
    } catch (error) {
      primary = error;
    }
    const errors: unknown[] = [];
    for (const cleanup of [
      async () => {
        if (admitted) await invoke("cleanup");
      },
      async () => {
        await stub.releaseWork(nativeLeaseToken(id));
      },
      async () => {
        await runInDurableObject(
          rawNativeSandbox(stub),
          async (_instance, state) => {
            await state.storage.delete("ownership-proof-execution");
          },
        );
      },
      async () => {
        await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
          purpose: "owned_test_reset",
          correlationId: crypto.randomUUID(),
        });
      },
    ]) {
      try {
        await cleanup();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length)
      throw new AggregateError(
        primary ? [primary, ...errors] : errors,
        "Namespace fixture cleanup failed",
      );
    if (primary) throw primary;
  },
);
