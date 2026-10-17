import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_QUOTA_POLICY, resolveQuotaPolicy } from "@vibeeasy/config";
import { expect, it } from "vitest";
import {
  type CommandInspection,
  executionEnvironment,
} from "../../../src/sandbox/native-io.js";
import { leasedNativeSandbox, rawNativeSandbox } from "./lease-fixture.js";
import { fixtureCommand } from "./privileged-fixture.js";

type Stub = Awaited<ReturnType<typeof leasedNativeSandbox>>;
const cursor = { stdoutCursor: 0, stderrCursor: 0 };

it("keeps an expired start as a known no-start without waking compute", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  const executionId = crypto.randomUUID();
  expect((await rawNativeSandbox(stub).inspectCompute()).status).toBe("cold");
  const result = await stub.startCommand(
    {
      argv: ["node", "-e", "process.exit(1)"],
      cwd: "/workspace/project",
      env: executionEnvironment(),
      deadlineMs: Date.now() - 1,
      maxOutputBytes: 4096,
    },
    executionId,
  );
  expect(result).toMatchObject({
    executionId,
    status: "terminal",
    commandStatus: "not_started",
    activity: "settled",
  });
  expect((await rawNativeSandbox(stub).inspectCompute()).status).toBe("cold");
});

function wait(
  stub: Stub,
  executionId: string,
  requestedMs: number,
  controller?: AbortController,
) {
  return rawNativeSandbox(stub)
    .fetch(
      new Request("https://project-sandbox.internal/private/command-wait", {
        method: "POST",
        body: JSON.stringify({
          executionId,
          ...cursor,
          requestedMs,
          deadlineMs: Date.now() + 12_000,
        }),
        signal: controller?.signal,
      }),
    )
    .then(async (response) => {
      expect(response.status).toBe(200);
      return response.json() as Promise<CommandInspection>;
    });
}

async function waitingCount(stub: Stub, expected: number) {
  const until = Date.now() + 2_000;
  while (Date.now() < until) {
    const count = await runInDurableObject(
      rawNativeSandbox(stub),
      async (instance) =>
        (instance as unknown as { waitingCommandInspections: number })
          .waitingCommandInspections,
    );
    if (count === expected) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Native observer count did not reach ${expected}`);
}

it.each([2, 1])(
  "inspects, waits and cancels an exact command across DO eviction with %i observer slots",
  async (maxWaitingCommandInspections) => {
    const id = crypto.randomUUID();
    const stub = await leasedNativeSandbox(id);
    const raw = rawNativeSandbox(stub);
    let override = false;
    try {
      await stub.mkdir("/workspace/project");
      const executionId = crypto.randomUUID();
      const startedAt = Date.now();
      const initial = await stub.startCommand(
        {
          argv: [
            "node",
            "-e",
            "process.stdout.write('ready'); setInterval(() => process.stdout.write('x'.repeat(8192)), 1)",
          ],
          cwd: "/workspace/project",
          env: executionEnvironment(),
          deadlineMs: Date.now() + 60_000,
          maxOutputBytes: 4096,
        },
        executionId,
      );
      expect(initial.executionId).toBe(executionId);
      expect(initial.status).toBe("running");
      await evictDurableObject(raw);
      if (
        maxWaitingCommandInspections !==
        DEFAULT_QUOTA_POLICY.observation.maxWaitingCommandInspections
      ) {
        await runInDurableObject(raw, async (instance) => {
          const owner = instance as unknown as { env: typeof env };
          owner.env = {
            ...owner.env,
            QUOTA_POLICY: resolveQuotaPolicy({
              observation: { maxWaitingCommandInspections },
            }),
          };
        });
        override = true;
      }
      const observed = await raw.inspectCommand(
        executionId,
        cursor,
        Date.now() + 5000,
      );
      expect(
        observed.status,
        JSON.stringify({
          status: observed.status,
          commandStatus: observed.commandStatus,
          phase: observed.phase,
          activity: observed.activity,
          elapsedMs: Date.now() - startedAt,
        }),
      ).toBe("running");
      expect(observed.stdout).toContain("ready");
      expect(observed.stdoutCursor).toBeLessThanOrEqual(4096);
      const disk = await fixtureCommand(stub, [
        "node",
        "-e",
        "const fs=require('fs');const dir='/run/vibeeasy-commands/'+process.argv[1];process.stdout.write(String(fs.statSync(dir+'/stdout').size+fs.statSync(dir+'/stderr').size))",
        executionId,
      ]);
      expect(Number(disk.stdout)).toBeLessThanOrEqual(4096);
      const expired = await wait(stub, executionId, 100);
      expect(expired.status).toBe("running");
      expect(
        (await raw.inspectCommand(executionId, cursor, Date.now() + 5000))
          .activity,
      ).toBe("active");
      const first = new AbortController();
      const pending = [wait(stub, executionId, 10_000, first)];
      await waitingCount(stub, 1);
      if (maxWaitingCommandInspections === 2) {
        pending.push(wait(stub, executionId, 10_000));
        await waitingCount(stub, 2);
      }
      const saturated = await wait(stub, executionId, 10_000);
      expect(saturated).toMatchObject({
        status: "saturated",
        retryAfterMs: 1000,
      });
      first.abort();
      await expect(pending[0]).rejects.toThrow();
      await waitingCount(stub, maxWaitingCommandInspections - 1);
      const immediate = await raw.inspectCommand(
        executionId,
        cursor,
        Date.now() + 5000,
      );
      expect(immediate.status).toBe("running");
      const intentKey = `native-command:${executionId}`;
      let originalIntent: Record<string, unknown> | undefined;
      await runInDurableObject(raw, async (_instance, state) => {
        originalIntent =
          await state.storage.get<Record<string, unknown>>(intentKey);
        if (!originalIntent) throw new Error("Native execution intent missing");
        await state.storage.put(intentKey, {
          ...originalIntent,
          generation: crypto.randomUUID(),
        });
      });
      try {
        expect(
          (await raw.inspectCommand(executionId, cursor, Date.now() + 5000))
            .status,
        ).toBe("unavailable");
        expect(
          (await raw.cancelCommand(executionId, cursor, Date.now() + 5000))
            .status,
        ).toBe("unavailable");
      } finally {
        if (originalIntent)
          await runInDurableObject(raw, async (_instance, state) =>
            state.storage.put(intentKey, originalIntent),
          );
      }
      expect(
        (await raw.inspectCommand(executionId, cursor, Date.now() + 5000))
          .status,
      ).toBe("running");
      const cancelled = await raw.cancelCommand(
        executionId,
        cursor,
        Date.now() + 12_000,
      );
      expect(cancelled.executionId).toBe(executionId);
      expect(cancelled.activity).toBe("settled");
      expect(cancelled.commandStatus).toBe("cancelled");
      if (maxWaitingCommandInspections === 2)
        expect((await pending[1])?.status).toBe("terminal");
      await waitingCount(stub, 0);
      const repeated = await raw.cancelCommand(
        executionId,
        cursor,
        Date.now() + 5000,
      );
      expect(repeated).toMatchObject({
        activity: "settled",
        commandStatus: "cancelled",
      });
      const next = await stub.runCommand({
        argv: ["node", "-e", "process.stdout.write('successor')"],
        cwd: "/workspace/project",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 10_000,
        maxOutputBytes: 4096,
      });
      expect(next).toMatchObject({
        kind: "result",
        stdout: "successor",
        execution_outcome: "completed",
      });
      expect(
        (await raw.cancelCommand(executionId, cursor, Date.now() + 5000))
          .commandStatus,
      ).toBe("cancelled");
    } finally {
      if (override)
        await runInDurableObject(raw, async (instance) => {
          const owner = instance as unknown as { env: typeof env };
          owner.env = { ...owner.env, QUOTA_POLICY: undefined };
        });
      await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  },
);

it("retains a known nonzero exit and partial output when its spool quota fills, then leaves it unchanged on late cancel", async () => {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  const executionId = crypto.randomUUID();
  try {
    await stub.mkdir("/workspace/project");
    await stub.startCommand(
      {
        argv: [
          "node",
          "-e",
          "process.stdout.write('x'.repeat(32768));process.stderr.write('partial error');process.exit(7)",
        ],
        cwd: "/workspace/project",
        env: executionEnvironment(),
        deadlineMs: Date.now() + 20_000,
        maxOutputBytes: 4096,
      },
      executionId,
    );
    const first = await rawNativeSandbox(stub).inspectCommand(
      executionId,
      cursor,
      Date.now() + 5000,
    );
    expect(first).toMatchObject({
      status: "terminal",
      commandStatus: "exited",
      exitCode: 7,
      activity: "settled",
      executionOutcome: "completed",
      truncated: true,
      outputFailure: false,
    });
    expect(first.stdout.length).toBeGreaterThan(0);
    expect(first.stdoutCursor + first.stderrCursor).toBeLessThanOrEqual(4096);
    const repeated = await rawNativeSandbox(stub).cancelCommand(
      executionId,
      cursor,
      Date.now() + 5000,
    );
    expect(repeated).toMatchObject({
      commandStatus: "exited",
      exitCode: 7,
      activity: "settled",
    });
    await fixtureCommand(stub, [
      "node",
      "-e",
      "const fs=require('fs');const p='/run/vibeeasy-commands/'+process.argv[1]+'/stdout';fs.renameSync(p,p+'.saved');fs.symlinkSync('/dev/null',p)",
      executionId,
    ]);
    const broken = await rawNativeSandbox(stub).inspectCommand(
      executionId,
      cursor,
      Date.now() + 5000,
    );
    expect(broken).toMatchObject({
      commandStatus: "exited",
      exitCode: 7,
      activity: "settled",
      outputFailure: true,
      outputFailureReason: "ELOOP",
      executionOutcome: "unknown",
      stderr: first.stderr,
    });
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
});
