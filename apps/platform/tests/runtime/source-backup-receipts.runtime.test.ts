import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  enrichError,
  getDiagnosticContext,
  projectPrivateError,
} from "../../src/errors.js";
import { projectOperations } from "../../src/ide/project-operation.js";
import { Telemetry } from "../../src/observability.js";
import { retireProjectCompute } from "../../src/sandbox/maintenance.js";
import {
  captureNativeOrigin,
  receiveNativeFailure,
} from "../../src/sandbox/native-error.js";
import { CloudflareWorkspaceComputeControl } from "../../src/sandbox/runtime.js";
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

// These offline diagnostic fixtures never invoke a real container. Admission
// still needs the Sandbox receiver's physical-presence observation.
async function bindColdOfflineContainer(
  stub: ReturnType<typeof env.PROJECT_SANDBOX.getByName>,
) {
  await runInDurableObject(stub, (instance) => {
    Object.defineProperty(instance, "container", {
      configurable: true,
      value: { running: false },
    });
  });
}

it.each(["absent", "inspection", "origin_sink_failed"] as const)(
  "470 retains retirement origin through real RPC and actual callers: %s",
  async (scenario) => {
    const id = newUuidV7();
    const intent = newUuidV7();
    const stub = env.PROJECT_SANDBOX.getByName(id);
    const authority = stub;
    await bindColdOfflineContainer(stub);
    const holder = await stub.claimWorkspaceMutation();
    if (holder.status !== "admitted")
      throw Error("Missing retirement fixture owner");
    let restore = () => {};
    let nativeCalls = 0;
    let inspections = 0;
    const records: Record<string, unknown>[] = [];
    const log = vi.spyOn(console, "error").mockImplementation((record) => {
      if (scenario === "origin_sink_failed")
        throw Error("Owned origin sink unavailable");
      records.push(record);
    });
    try {
      await runInDurableObject(stub, (instance) => {
        const previous = instance.retireIdleCompute;
        restore = () => {
          instance.retireIdleCompute = previous;
        };
        instance.retireIdleCompute = async () => {
          nativeCalls++;
          throw enrichError(
            new TypeError(
              "Native retirement storage read refused secret=retirement-origin-canary",
            ),
            { phase: "idle_retirement" },
          );
        };
      });
      const control = new CloudflareWorkspaceComputeControl({
        PROJECT_SANDBOX: {
          getByName: () => ({
            // Only the independent receipt-read rejection is injected here.
            inspectIdleRetirement: async (value: string) => {
              inspections++;
              if (scenario === "inspection" && inspections === 2)
                throw Error(
                  "Receipt inspection connection lost secret=receipt-origin-canary",
                );
              return stub.inspectIdleRetirement(value);
            },
            perform: (...args: Parameters<typeof stub.perform>) =>
              stub.perform(...args),
          }),
        },
      } as never);
      const failure = await control
        .retire(id, holder.owner.token, intent)
        .catch((error) => error);
      const origin = records.find(
        (record) => record.event === "platform.error",
      );
      expect(nativeCalls).toBe(1);
      expect(inspections).toBe(2);
      expect(getDiagnosticContext(failure)?.origin_error_id).toBe(
        origin?.error_id,
      );
      if (scenario === "origin_sink_failed") expect(origin).toBeUndefined();
      else expect(origin?.error_id).toEqual(expect.any(String));
      // The operations response crosses real RPC; local WeakMap context cannot survive it.
      const remote = await runInDurableObject(authority, () => failure);
      const retire = vi.fn(async () => {
        throw remote;
      });
      const received = await projectOperations
        .run(
          {
            projectId: id,
            token: holder.owner.token,
            signal: new AbortController().signal,
          },
          () =>
            retireProjectCompute(
              {
                WORKSPACE_OPERATIONS: { retireWorkspaceCompute: retire },
              } as never,
              id,
              intent,
            ),
        )
        .catch((error) => error);
      expect(retire).toHaveBeenCalledExactlyOnceWith(
        id,
        holder.owner.token,
        intent,
      );
      expect(getDiagnosticContext(received)?.origin_error_id).toBe(
        origin?.error_id,
      );
      const sourceRecords: Record<string, unknown>[] = [];
      const sourceSink = {
        log: (record: Record<string, unknown>) => {
          sourceRecords.push(record);
        },
        warn: (record: Record<string, unknown>) => {
          sourceRecords.push(record);
        },
        error: (record: Record<string, unknown>) => {
          sourceRecords.push(record);
        },
      };
      // Same source projection used by WorkspaceMaintenance before the alarm RPC.
      const maintenance = captureNativeOrigin(
        enrichError(received, { phase: "maintenance.retire" }),
        env,
        id,
        "maintenance.retire",
        sourceSink,
      );
      const terminalRemote = await runInDurableObject(
        authority,
        () => maintenance,
      );
      let terminal: unknown;
      try {
        receiveNativeFailure(terminalRemote);
      } catch (error) {
        terminal = error;
      }
      const callerRecords: Record<string, unknown>[] = [];
      const callerSink = {
        log: (record: Record<string, unknown>) => {
          callerRecords.push(record);
        },
        warn: (record: Record<string, unknown>) => {
          callerRecords.push(record);
        },
        error: (record: Record<string, unknown>) => {
          callerRecords.push(record);
        },
      };
      const defect = vi.fn();
      const telemetry = new Telemetry(
        {
          service: "platform",
          environment: "local",
          release: "470",
          trace_id: crypto.randomUUID(),
        },
        {},
        callerSink,
        undefined,
        defect,
      );
      telemetry.capture(terminal);
      expect(defect).toHaveBeenCalledOnce();
      expect(sourceRecords).toHaveLength(1);
      expect(callerRecords).toHaveLength(1);
      expect(callerRecords[0]?.origin_error_id).toBe(
        sourceRecords[0]?.error_id,
      );
      const evidence = JSON.stringify(callerRecords);
      expect(evidence).toContain("Native retirement storage read refused");
      expect(evidence).toContain("maintenance.retire");
      if (origin) expect(evidence).toContain(String(origin.error_id));
      if (scenario === "inspection") {
        expect(evidence).toContain("Receipt inspection connection lost");
        expect(evidence).toContain("idle_retirement.inspection");
      }
      expect(evidence).not.toMatch(
        /retirement-origin-canary|receipt-origin-canary/,
      );
      expect(await stub.inspectDestruction()).toBeNull();
    } finally {
      try {
        await runInDurableObject(stub, async (_instance, state) => {
          restore();
          await state.storage.deleteAlarm();
          await state.storage.deleteAll();
        });
        await runInDurableObject(authority, async (_instance, state) => {
          await state.storage.deleteAlarm();
          await state.storage.deleteAll();
        });
      } finally {
        log.mockRestore();
      }
    }
  },
);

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

  it("452-A retains receipt and receiver inspection causes through the native receiver and handled RPC transport and keeps native activity fenced", async () => {
    const projectId = crypto.randomUUID();
    const operationId = crypto.randomUUID();
    const stub = env.PROJECT_SANDBOX.getByName(projectId);
    await bindColdOfflineContainer(stub);
    const holder = await stub.claimWorkspaceMutation();
    if (holder.status !== "admitted") throw Error("Missing fixture holder");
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
          .perform(holder.owner.token, "backupSource", [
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
      expect(
        await stub.releaseWorkspaceMutation(
          holder.owner.token,
          holder.owner.epoch,
        ),
      ).toBe(false);
      restore();
      await evictDurableObject(stub);
      expect(await stub.inspectSourceBackup(operationId)).toEqual({
        status: "pending",
      });
      await runInDurableObject(stub, async (_instance, state) => {
        expect(
          (
            await state.storage.get<{ owner: { nativeActivity: string } }>(
              "workspace-admission",
            )
          )?.owner.nativeActivity,
        ).toBe("unknown");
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
