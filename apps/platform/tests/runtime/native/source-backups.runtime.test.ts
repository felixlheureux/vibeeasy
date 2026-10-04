import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  DirectoryBackup,
  type DirectoryBackupGatewayBinding,
  SandboxBackupError,
  SandboxFileError,
} from "@cloudflare/sandbox";
import { describe, expect, it } from "vitest";
import { executionEnvironment } from "../../../src/sandbox/native-io.js";
import {
  SOURCE_BACKUP_STORAGE,
  SourceBackupReceipts,
} from "../../../src/sandbox/source-backups.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
async function owned(work: (stub: Stub, id: string) => Promise<void>) {
  const id = crypto.randomUUID();
  const stub = await leasedNativeSandbox(id);
  try {
    await stub.ensureCompute();
    await stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
    await work(stub, id);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}
async function command(stub: Stub, argv: [string, ...string[]]) {
  const result = await stub.runCommand({
    argv,
    cwd: "/workspace",
    env: executionEnvironment(),
    deadlineMs: Date.now() + 10_000,
    maxOutputBytes: 4096,
  });
  expect(result).toMatchObject({
    kind: "result",
    exit_code: 0,
    execution_outcome: "completed",
  });
  return result;
}

describe("DirectoryBackup with real native compute and R2 gateway", () => {
  it("retains the exact completed record across lost return, DO restart and physical destruction", async () =>
    owned(async (stub, id) => {
      await command(stub, [
        "sh",
        "-c",
        "mkdir -p /workspace/project/.git /workspace/project/node_modules; printf history > /workspace/project/.git/proof; printf source > /workspace/project/proof; printf private > /workspace/project/ignored; printf ignored > /workspace/project/.gitignore; printf cache > /workspace/project/node_modules/cache",
      ]);
      const operationId = crypto.randomUUID();
      expect(await stub.inspectSourceBackup(operationId)).toBeNull();
      // Discard the successful RPC value just as a caller with a lost response would.
      await stub.backupSource(operationId, Date.now() + 20_000);
      const receipt = await stub.inspectSourceBackup(operationId);
      expect(receipt?.status).toBe("ready");
      if (receipt?.status !== "ready") throw new Error("missing record");
      const key = `${SOURCE_BACKUP_STORAGE.prefix}${receipt.record.id}.tar.zst`;
      const object = await env.DEVELOPMENT_SOURCE_BACKUPS.head(key);
      expect(object?.size).toBe(receipt.record.size);
      const data = await env.DEVELOPMENT_SOURCE_BACKUPS.get(key);
      if (!data) throw new Error("missing backup object");
      const hash = await crypto.subtle.digest(
        "SHA-256",
        await data.arrayBuffer(),
      );
      expect(
        Array.from(new Uint8Array(hash), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join(""),
      ).toBe(receipt.record.sha256);
      await evictDurableObject(rawNativeSandbox(stub));
      const fresh = currentNativeSandbox(id);
      expect(await fresh.inspectSourceBackup(operationId)).toEqual(receipt);
      const before = await env.DEVELOPMENT_SOURCE_BACKUPS.list({
        prefix: SOURCE_BACKUP_STORAGE.prefix,
      });
      expect(
        await fresh.backupSource(operationId, Date.now() + 20_000),
      ).toEqual(receipt.record);
      expect(
        (
          await env.DEVELOPMENT_SOURCE_BACKUPS.list({
            prefix: SOURCE_BACKUP_STORAGE.prefix,
          })
        ).objects,
      ).toEqual(before.objects);
      // Exercise SDK extraction into an absent runtime target; production restore callers remain untouched.
      await runInDurableObject(
        rawNativeSandbox(fresh),
        async (_instance, state) => {
          if (!state.container) throw new Error("container missing");
          const backups = new DirectoryBackup(
            state.container,
            state.exports.DirectoryBackupGateway,
            SOURCE_BACKUP_STORAGE,
          );
          await backups.restore(receipt.record, {
            dir: "/workspace/source-backup-proof",
          });
        },
      );
      await command(fresh, [
        "sh",
        "-c",
        "test -f /workspace/source-backup-proof/.git/proof; test -f /workspace/source-backup-proof/proof; test ! -e /workspace/source-backup-proof/ignored; test ! -e /workspace/source-backup-proof/node_modules",
      ]);
      await fresh.destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
      expect(await fresh.inspectSourceBackup(operationId)).toEqual(receipt);
      expect(await fresh.inspectCompute()).toEqual({ status: "cold" });
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
    }));

  it("leaves interrupted intent inspectable after DO restart and never blindly recaptures", async () =>
    owned(async (stub, id) => {
      const operationId = crypto.randomUUID();
      let uploadId = "",
        key = "";
      // Abort the DO after real multipart creation, before returning its ID.
      // This makes interruption deterministic without racing archive timing.
      const capture = runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("container missing");
          const gateway: DirectoryBackupGatewayBinding = (options) => {
            const endpoint = state.exports.DirectoryBackupGateway(options);
            return new Proxy(endpoint, {
              get(target, property) {
                if (property === "createUpload")
                  return async (name?: string) => {
                    uploadId = await target.createUpload(name);
                    if (options.props.mode !== "control")
                      throw new Error("control grant required");
                    key = options.props.key;
                    state.abort("owned multipart interruption");
                  };
                const value = Reflect.get(target, property);
                return typeof value === "function"
                  ? (...args: unknown[]) => Reflect.apply(value, target, args)
                  : value;
              },
            });
          };
          const receipts = new SourceBackupReceipts(state.storage);
          const backups = new DirectoryBackup(
            state.container,
            gateway,
            SOURCE_BACKUP_STORAGE,
          );
          await receipts.capture(operationId, () =>
            backups.backup({ dir: "/workspace/project" }),
          );
        },
      ).catch((error: unknown) => error);
      try {
        expect(await capture).toBeInstanceOf(Error);
        const fresh = currentNativeSandbox(id);
        expect(await fresh.inspectSourceBackup(operationId)).toEqual({
          status: "pending",
        });
        await expect(
          fresh.backupSource(operationId, Date.now() + 20_000),
        ).rejects.toThrow();
        expect(await fresh.inspectSourceBackup(operationId)).toEqual({
          status: "pending",
        });
        expect(await env.DEVELOPMENT_SOURCE_BACKUPS.head(key)).toBeNull();
      } finally {
        // Explicit fixture-owned abort; deployed orphan cleanup belongs to the
        // verified bucket lifecycle, never a runtime scanner.
        await env.DEVELOPMENT_SOURCE_BACKUPS.resumeMultipartUpload(
          key,
          uploadId,
        ).abort();
      }
    }));

  it("rejects inactive gateway access and supplies no R2 credentials to compute", async () =>
    owned(async (stub) => {
      const reply = await command(stub, [
        "sh",
        "-c",
        "test -z \"$AWS_ACCESS_KEY_ID$AWS_SECRET_ACCESS_KEY$R2_ACCESS_KEY_ID$R2_SECRET_ACCESS_KEY\"; curl --silent --max-time 3 --output /dev/null --write-out '%{http_code}' http://backups.sandbox.internal/object",
      ]);
      expect(reply).toMatchObject({ stdout: "403" });
    }));

  it("handles abort and bad binding without creating a completed record", async () =>
    owned(async (stub) => {
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (_instance, state) => {
          if (!state.container) throw new Error("container missing");
          const backups = new DirectoryBackup(
            state.container,
            state.exports.DirectoryBackupGateway,
            SOURCE_BACKUP_STORAGE,
          );
          const signal = AbortSignal.abort(new Error("owned abort"));
          await expect(
            backups.backup({ dir: "/workspace/project", signal }),
          ).rejects.toThrow("owned abort");
          const controller = new AbortController();
          let abortedKey = "";
          const gateway: DirectoryBackupGatewayBinding = (options) => {
            const endpoint = state.exports.DirectoryBackupGateway(options);
            return new Proxy(endpoint, {
              get(target, property) {
                if (property === "createUpload")
                  return async (name?: string) => {
                    const id = await target.createUpload(name);
                    if (options.props.mode !== "control")
                      throw new Error("control grant required");
                    abortedKey = options.props.key;
                    controller.abort(new Error("owned active abort"));
                    return id;
                  };
                const value = Reflect.get(target, property);
                return typeof value === "function"
                  ? (...args: unknown[]) => Reflect.apply(value, target, args)
                  : value;
              },
            });
          };
          const active = new DirectoryBackup(
            state.container,
            gateway,
            SOURCE_BACKUP_STORAGE,
          );
          const receipts = new SourceBackupReceipts(state.storage);
          const operationId = crypto.randomUUID();
          await expect(
            receipts.capture(operationId, () =>
              active.backup({
                dir: "/workspace/project",
                signal: controller.signal,
              }),
            ),
          ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
          expect(await receipts.inspect(operationId)).toEqual({
            status: "pending",
          });
          expect(
            await env.DEVELOPMENT_SOURCE_BACKUPS.head(abortedKey),
          ).toBeNull();
          const invalid = new DirectoryBackup(
            state.container,
            state.exports.DirectoryBackupGateway,
            { ...SOURCE_BACKUP_STORAGE, binding: "MISSING_SOURCE_BACKUPS" },
          );
          await expect(
            invalid.backup({ dir: "/workspace/project" }),
          ).rejects.toThrow("R2 bucket binding");
        },
      );
    }));

  it("classifies actual file failures and corrupted provider objects without replacing the target", async () =>
    owned(async (stub) => {
      const operationId = crypto.randomUUID();
      await command(stub, [
        "sh",
        "-c",
        "printf original > /workspace/project/integrity-proof",
      ]);
      const record = await stub.backupSource(operationId, Date.now() + 20_000);
      const key = `${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`;
      try {
        await env.DEVELOPMENT_SOURCE_BACKUPS.put(key, "corrupt");
        await runInDurableObject(
          rawNativeSandbox(stub),
          async (_instance, state) => {
            if (!state.container) throw new Error("container missing");
            const backups = new DirectoryBackup(
              state.container,
              state.exports.DirectoryBackupGateway,
              SOURCE_BACKUP_STORAGE,
            );
            const corrupt = await backups
              .restore(record)
              .catch((error: unknown) => error);
            expect(SandboxBackupError.is(corrupt)).toBe(true);
            expect(corrupt).toMatchObject({ code: "BACKUP_INTEGRITY" });
            const missing = await backups
              .backup({ dir: "/workspace/missing-backup-dir" })
              .catch((error: unknown) => error);
            expect(SandboxFileError.is(missing)).toBe(true);
            expect(missing).toMatchObject({ code: "ENOENT" });
          },
        );
        await command(stub, [
          "sh",
          "-c",
          'test "$(cat /workspace/project/integrity-proof)" = original',
        ]);
      } finally {
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
      }
    }));
});
