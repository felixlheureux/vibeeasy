import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import type { Env } from "../../../src/env.js";
import { withWorkspaceMutation } from "../../../src/ide/workspace-admission-client.js";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import { getProjectSandbox } from "../../../src/sandbox/runtime.js";

const deadline = () => Date.now() + 30_000;
const runtimeEnv = env as Env;
const destroy = async (id: string) =>
  env.PROJECT_SANDBOX.getByName(id).destroyCompute({
    purpose: "owned_test_reset",
    correlationId: crypto.randomUUID(),
  });

it("rejects a paused old caller after a successor changes source", async () => {
  const id = newUuidV7();
  const stub = env.PROJECT_SANDBOX.getByName(id);
  let entered!: () => void;
  const enteredPromise = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let resume!: () => void;
  const resumed = new Promise<void>((resolve) => {
    resume = resolve;
  });
  let oldToken = "";
  let oldEpoch = 0;
  const old = withWorkspaceMutation(
    env.PROJECT_SANDBOX,
    id,
    async (control) => {
      const captured = getProjectSandbox(runtimeEnv, id);
      await runInDurableObject(stub, async (_instance, state) => {
        const record = await state.storage.get<{
          owner: { token: string; epoch: number };
        }>("workspace-admission");
        if (!record?.owner) throw new Error("old owner missing");
        oldToken = record.owner.token;
        oldEpoch = record.owner.epoch;
      });
      expect(await control.current()).toBe(0);
      entered();
      await resumed;
      await expect(
        captured.mkdir("/workspace/project/stale", deadline()),
      ).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      return "obsolete";
    },
  );
  try {
    await enteredPromise;
    expect(await stub.releaseWorkspaceMutation(oldToken, oldEpoch)).toBe(true);
    await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
      const current = getProjectSandbox(runtimeEnv, id);
      await current.mkdir("/workspace/project", deadline());
      await current.writeSource(
        "/workspace/project/value",
        new TextEncoder().encode("successor"),
        deadline(),
      );
    });
    resume();
    await expect(old).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
    });
    await withWorkspaceMutation(env.PROJECT_SANDBOX, id, async () => {
      const bytes = await getProjectSandbox(runtimeEnv, id).readSource(
        "/workspace/project/value",
        128,
        deadline(),
      );
      expect(bytes && new TextDecoder().decode(bytes)).toBe("successor");
    });
  } finally {
    resume();
    await old.catch(() => {});
    await destroy(id);
  }
});

it("reattaches a running command after DO eviction and grants only after local settlement", async () => {
  const id = newUuidV7();
  const stub = env.PROJECT_SANDBOX.getByName(id);
  const admitted = await stub.claimWorkspaceMutation("exec");
  if (admitted.status !== "admitted")
    throw new Error("first admission missing");
  const executionId = crypto.randomUUID();
  const until = Date.now() + DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs;
  try {
    const started = await stub.perform(admitted.owner.token, "startCommand", [
      {
        argv: ["sleep", "2"],
        cwd: "/workspace",
        env: executionEnvironment(),
        deadlineMs: until,
        maxOutputBytes: 4096,
      },
      executionId,
    ]);
    expect(started).toMatchObject({ executionId });
    await evictDurableObject(stub);
    const busy = await stub.claimWorkspaceMutation("other");
    expect(busy).toMatchObject({
      status: "busy",
      owner: { executionId, token: admitted.owner.token },
    });
    const response = await stub.fetch(
      new Request("https://project-sandbox.internal/private/command-wait", {
        method: "POST",
        body: JSON.stringify({
          executionId,
          stdoutCursor: 0,
          stderrCursor: 0,
          requestedMs: 10_000,
          deadlineMs: until,
        }),
      }),
    );
    expect(response.status).toBe(200);
    const inspected = (await response.json()) as {
      status: string;
      commandStatus: string;
    };
    expect(inspected).toMatchObject({
      status: "terminal",
      commandStatus: "exited",
    });
    // The command's terminal receipt can precede pinned-namespace cleanup.
    // Observe the exact execution until local writer settlement is proven.
    await expect
      .poll(
        async () =>
          (
            await stub.inspectCommand(
              executionId,
              { stdoutCursor: 0, stderrCursor: 0 },
              until,
            )
          ).activity,
        { interval: 100, timeout: 15_000 },
      )
      .toBe("settled");
    const next = await stub.claimWorkspaceMutation("other");
    expect(next.status).toBe("admitted");
    if (next.status !== "admitted")
      throw new Error("settled owner still active");
    expect(
      await stub.releaseWorkspaceMutation(next.owner.token, next.owner.epoch),
    ).toBe(true);
    expect(await stub.inspectDestruction()).toBeNull();
  } finally {
    await destroy(id);
  }
});
