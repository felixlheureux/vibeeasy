import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext, projectPrivateError } from "../../src/errors.js";
import { receiveNativeFailure } from "../../src/sandbox/native-error.js";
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

  it.each(["inspection", "failure_receipt"])(
    "preserves backup rejection and failed %s without recapture",
    async (phase) => {
      const stub = env.PROJECT_SANDBOX.getByName(crypto.randomUUID());
      await runInDurableObject(stub, async (_instance, state) => {
        const operationId = crypto.randomUUID();
        const storage = new Proxy(state.storage, {
          get(target, property) {
            if (phase === "inspection" && property === "get")
              return async () => {
                throw new Error("receipt read unavailable");
              };
            if (phase === "failure_receipt" && property === "put")
              return async () => {
                throw new Error("failure receipt write unavailable");
              };
            const value = Reflect.get(target, property);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        let calls = 0;
        const receipts = new SourceBackupReceipts(storage);
        const error = await receipts
          .capture(operationId, async () => {
            calls++;
            throw Object.assign(
              new Error("upload transfer rejected token=receipt-canary"),
              {
                name: "SandboxBackupError",
                code: "BACKUP_TRANSFER",
                operation: "backup",
                path: "/workspace/project",
                detail: "upload transfer rejected",
              },
            );
          })
          .catch((error) => error);
        expect(error.code).toBe("workspace.outcome_unknown");
        const evidence = JSON.stringify(projectPrivateError(error).evidence);
        expect(evidence).toContain("upload transfer rejected");
        expect(evidence).toContain(
          phase === "inspection"
            ? "receipt read unavailable"
            : "failure receipt write unavailable",
        );
        expect(evidence).toContain(
          `source_backup.${phase === "inspection" ? "receipt_inspection" : phase}`,
        );
        expect(evidence).not.toContain("receipt-canary");
        expect(
          await new SourceBackupReceipts(state.storage).inspect(operationId),
        ).toEqual({ status: "pending" });
        await expect(
          new SourceBackupReceipts(state.storage).capture(
            operationId,
            async () => {
              calls++;
              return record();
            },
          ),
        ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
        expect(calls).toBe(1);
      });
    },
  );

  it("452-A retains receipt and receiver inspection causes through the native receiver and handled RPC transport and keeps the durable effect fenced", async () => {
    const projectId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    const stub = env.PROJECT_SANDBOX.getByName(projectId);
    const coordinator = env.PROJECT_COORDINATOR.getByName(projectId);
    const holder = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + 10_000,
    );
    if (holder.status !== "acquired") throw Error("Missing fixture holder");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let restore = () => {};
    let calls = 0;
    try {
      await runInDurableObject(stub, async (instance, state) => {
        const originalBackup = instance.backupSource;
        const originalReceipts = Reflect.get(instance, "sourceBackupReceipts");
        const receipts = new SourceBackupReceipts(
          new Proxy(state.storage, {
            get(target, property) {
              if (property === "get")
                return async () => {
                  throw new Error("owned receipt storage EIO");
                };
              const value = Reflect.get(target, property);
              return typeof value === "function" ? value.bind(target) : value;
            },
          }),
        );
        Reflect.set(instance, "sourceBackupReceipts", receipts);
        instance.backupSource = async () =>
          receipts.capture(operationId, async () => {
            calls++;
            throw new Error("owned backup reply lost token=rpc-backup-canary");
          });
        restore = () => {
          instance.backupSource = originalBackup;
          Reflect.set(instance, "sourceBackupReceipts", originalReceipts);
        };
      });
      const remote = await runInDurableObject(stub, async (instance) =>
        instance
          .perform(holder.token, "backupSource", [
            operationId,
            Date.now() + 10_000,
          ])
          .catch((error) => error),
      );
      let received: unknown;
      try {
        receiveNativeFailure(remote);
      } catch (error) {
        received = error;
      }
      const records = log.mock.calls
        .map((call) => call[0])
        .filter((record) => record?.event === "platform.error");
      expect(records).toHaveLength(1);
      const emitted = JSON.stringify(records[0]);
      expect(emitted).toContain("owned backup reply lost");
      expect(emitted).toContain("owned receipt storage EIO");
      expect(emitted).toContain("source_backup.receipt_inspection");
      expect(emitted).toContain("source_backup.receiver_inspection");
      expect(emitted).not.toContain("rpc-backup-canary");
      const evidence = JSON.stringify(projectPrivateError(received).evidence);
      expect(evidence).toContain("owned backup reply lost");
      expect(evidence).toContain("owned receipt storage EIO");
      expect(getDiagnosticContext(received)?.origin_error_id).toBe(
        records[0]?.error_id,
      );
      expect(calls).toBe(1);
      expect(await coordinator.release(holder.token, holder.epoch)).toBe(false);
      restore();
      await evictDurableObject(stub);
      expect(await stub.inspectSourceBackup(operationId)).toEqual({
        status: "pending",
      });
      await runInDurableObject(coordinator, async (_instance, state) => {
        expect(
          Object.keys((await state.storage.get("admitted-effects")) ?? {}),
        ).toHaveLength(1);
      });
    } finally {
      restore();
      log.mockRestore();
    }
    // Isolated workerd storage teardown owns this deliberately fenced fixture.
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
