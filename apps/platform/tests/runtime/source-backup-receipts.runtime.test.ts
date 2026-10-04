import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { SourceBackupReceipts } from "../../src/sandbox/source-backups.js";

const record = () => ({
  commit_sha: "b".repeat(40),
  record: {
    id: crypto.randomUUID(),
    dir: "/workspace/project" as const,
    size: 100,
    sha256: "a".repeat(64),
    format: "tar+zstd/1" as const,
  },
});

describe("completed source record reconciliation in real DO storage", () => {
  it("rejects concurrent duplicate capture and recovers the exact durable result after a lost return and eviction", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    const operationId = crypto.randomUUID(),
      expected = record();
    await runInDurableObject(stub, async (_instance, state) => {
      const receipts = new SourceBackupReceipts(state.storage);
      let entered!: () => void, finish!: () => void;
      const started = new Promise<void>((resolve) => {
        entered = resolve;
      });
      const complete = new Promise<void>((resolve) => {
        finish = resolve;
      });
      let calls = 0;
      const capture = receipts.capture(operationId, async () => {
        calls++;
        entered();
        await complete;
        return expected;
      });
      await started;
      await expect(
        receipts.capture(operationId, async () => {
          calls++;
          return record();
        }),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      finish();
      await capture;
      expect(calls).toBe(1);
    });
    await evictDurableObject(stub);
    expect(await stub.inspectSourceBackup(operationId)).toEqual({
      status: "ready",
      ...expected,
    });
  });

  it("leaves a failed completed-record write pending and refuses another provider invocation", async () => {
    const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
    const operationId = crypto.randomUUID();
    await runInDurableObject(stub, async (_instance, state) => {
      let failReady = true,
        calls = 0;
      const storage = new Proxy(state.storage, {
        get(target, property) {
          if (property === "put")
            return async (key: string, value: unknown) => {
              if (failReady) throw new Error("owned storage failure");
              return target.put(key, value);
            };
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const receipts = new SourceBackupReceipts(storage);
      const backup = async () => {
        calls++;
        return record();
      };
      await expect(receipts.capture(operationId, backup)).rejects.toMatchObject(
        { code: "workspace.outcome_unknown" },
      );
      failReady = false;
      expect(await receipts.inspect(operationId)).toEqual({
        status: "pending",
      });
      await expect(receipts.capture(operationId, backup)).rejects.toMatchObject(
        { code: "workspace.outcome_unknown" },
      );
      expect(calls).toBe(1);
    });
    await evictDurableObject(stub);
    expect(await stub.inspectSourceBackup(operationId)).toEqual({
      status: "pending",
    });
  });

  it("retains rejected object identity when retirement deletion is unknown and refuses recapture", async () => {
    await runInDurableObject(
      env.PROJECT_SANDBOX.getByName(crypto.randomUUID()),
      async (_instance, state) => {
        const receipts = new SourceBackupReceipts(state.storage);
        const operationId = crypto.randomUUID();
        const rejected = record().record;
        await expect(
          receipts.capture(operationId, async () => {
            await receipts.retire(operationId, rejected, async () => {
              throw new Error("lost delete response");
            });
            return record();
          }),
        ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
        expect(await receipts.inspect(operationId)).toEqual({
          status: "retiring",
          record: rejected,
        });
        let invoked = false;
        await expect(
          receipts.capture(operationId, async () => {
            invoked = true;
            return record();
          }),
        ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
        expect(invoked).toBe(false);
      },
    );
  });

  it("has no ready record on abort, provider rejection or malformed provider return", async () => {
    await runInDurableObject(
      env.PROJECT_SANDBOX.getByName(crypto.randomUUID()),
      async (_instance, state) => {
        const receipts = new SourceBackupReceipts(state.storage);
        for (const [failure, status] of [
          [new Error("abort or RPC failure"), "pending"],
          [
            Object.assign(new Error("private provider detail"), {
              name: "SandboxBackupError",
              code: "BACKUP_TRANSFER",
              operation: "backup",
              path: "/workspace/project",
              detail: "private provider detail",
            }),
            "failed",
          ],
        ] as const) {
          const operationId = crypto.randomUUID();
          await expect(
            receipts.capture(operationId, async () => {
              throw failure;
            }),
          ).rejects.toThrow();
          expect(await receipts.inspect(operationId)).toEqual({ status });
        }
        const operationId = crypto.randomUUID();
        await expect(
          receipts.capture(operationId, async () => ({
            ...record(),
            record: { ...record().record, dir: "/workspace/other" },
          })),
        ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
        expect(await receipts.inspect(operationId)).toEqual({
          status: "pending",
        });
      },
    );
  });
});
