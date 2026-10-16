import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  DirectoryBackup,
  type DirectoryBackupGatewayBinding,
  SandboxBackupError,
  SandboxFileError,
} from "@cloudflare/sandbox";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
  templateSource,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  executionEnvironment,
  type SandboxIo,
} from "../../../src/sandbox/native-io.js";
import { SourceBackupStore } from "../../../src/sandbox/source-backup-store.js";
import {
  SOURCE_BACKUP_STORAGE,
  SourceBackupReceipts,
} from "../../../src/sandbox/source-backups.js";
import { bootstrapTemplate } from "../../../src/sandbox/template-bootstrap.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import {
  currentNativeSandbox as leasedCurrentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
  rawNativeSandbox,
} from "./lease-fixture.js";

import { nativePhase, traceSourceExec } from "./phase-fixture.js";
import { fixtureCommand } from "./privileged-fixture.js";

// Vitest cancellation stops the wait, not the DO callback. Retain the whole
// fixture (including object cleanup and destruction) before releasing its lease.
const continuations = new Set<Promise<unknown>>();
const fixtureSignals = new Map<string, AbortSignal>();
let fixtureSignal: AbortSignal;
beforeEach(({ signal }) => {
  if (continuations.size)
    throw new Error("Previous source fixture has not settled");
  fixtureSignal = signal;
  signal.addEventListener(
    "abort",
    () => {
      console.info(
        `[native source lifetime] cancelled: outstanding=${continuations.size}`,
      );
    },
    { once: true },
  );
});
async function settleSourceFixtures() {
  const failures: unknown[] = [];
  while (continuations.size) {
    for (const result of await Promise.allSettled([...continuations]))
      if (result.status === "rejected") failures.push(result.reason);
  }
  if (failures.length)
    throw new AggregateError(failures, "Source fixture settlement failed");
}
// Imported lease-fixture cleanup runs after this hook under Vitest's stack
// ordering. A hook timeout also leaves beforeEach admission closed until settled.
afterEach(async () => {
  await nativePhase("source fixture settlement", settleSourceFixtures);
  expect(continuations.size).toBe(0);
});
function trackSourceFixture(work: () => Promise<void>) {
  const continuation = work();
  continuations.add(continuation);
  void continuation
    .finally(() => continuations.delete(continuation))
    .catch(() => {});
  return continuation;
}

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
function currentNativeSandbox(id: string) {
  const signal = fixtureSignals.get(id);
  if (!signal) throw new Error("Source fixture signal missing");
  return leasedCurrentNativeSandbox(id, signal);
}
function owned(
  work: (stub: Stub, id: string, signal: AbortSignal) => Promise<void>,
  signal = fixtureSignal,
) {
  signal = AbortSignal.any([fixtureSignal, signal]);
  return trackSourceFixture(async () => {
    const id = crypto.randomUUID();
    fixtureSignals.set(id, signal);
    try {
      const stub = await leasedNativeSandbox(id, signal);
      await nativePhase("source fixture compute start", () =>
        stub.ensureCompute(),
      );
      await nativePhase("source fixture hold", () =>
        stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000),
      );
      await stub.mkdir("/workspace/project");
      await command(stub, [
        "sh",
        "-c",
        "git -C /workspace/project init -b vibeeasy/dev; git -C /workspace/project -c user.name=Proof -c user.email=proof@example.com commit --allow-empty -m initial",
      ]);
      await nativePhase("source fixture body", () => work(stub, id, signal));
    } finally {
      try {
        await nativePhase("source fixture destroy", () =>
          env.PROJECT_SANDBOX.getByName(id).destroyCompute({
            purpose: "owned_test_reset",
            correlationId: crypto.randomUUID(),
          }),
        );
      } finally {
        fixtureSignals.delete(id);
      }
    }
  });
}
async function command(
  stub: Pick<SandboxIo, "runCommand">,
  argv: [string, ...string[]],
) {
  // Every assertion/setup in a compound fixture script must succeed.
  if (argv[0] === "sh" && argv[1] === "-c")
    argv = ["sh", "-ec", ...argv.slice(2)];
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

// Narrow native coverage-port proof; actual PostgreSQL finalization is covered
// by checkpoint integration. This is not a fabricated public save response.
async function coverNativeCapture(
  stub: Stub,
  capture: Awaited<ReturnType<Stub["backupSource"]>>,
) {
  const position = await stub.checkpointContinuityPosition(Date.now() + 10_000);
  const checkpointId = crypto.randomUUID();
  expect(
    await stub.coverCheckpointContinuity(
      position,
      {
        checkpointId,
        backupId: capture.record.id,
        commitSha: capture.commit_sha,
        archiveSha256: capture.record.sha256,
      },
      Date.now() + 10_000,
    ),
  ).toBe(true);
  return checkpointId;
}
async function loseFixtureCompute(stub: Stub) {
  const hold = await runInDurableObject(
    rawNativeSandbox(stub),
    async (_instance, state) =>
      state.storage.get<{ token: string }>("active-work"),
  );
  if (hold) expect(await stub.releaseWork(hold.token)).toBe(true);
  await runInDurableObject(rawNativeSandbox(stub), async (_instance, state) => {
    if (!state.container) throw Error("Missing owned container");
    // Exact owned instance loss, distinct from an attributed operator reset
    // whose intentionally sticky loss-risk receipt must remain blocking.
    await state.container.destroy();
  });
}

describe("DirectoryBackup with real native compute and R2 gateway", () => {
  it("retains cancelled fixture ownership until its callback and cleanup settle", async () => {
    const cancellation = new AbortController();
    const entered = Promise.withResolvers<string>();
    const resume = Promise.withResolvers<void>();
    const work = owned(async (stub, id) => {
      entered.resolve(id);
      await resume.promise;
      await expect(
        stub.writeSource(
          "/workspace/project/late",
          new TextEncoder().encode("must not write"),
          Date.now() + 10_000,
        ),
      ).rejects.toThrow("owned fixture cancellation");
    }, cancellation.signal);
    let settlement: Promise<void> | undefined;
    try {
      const id = await Promise.race([
        entered.promise,
        work.then(() => {
          throw new Error("Fixture exited before barrier");
        }),
      ]);
      cancellation.abort(new Error("owned fixture cancellation"));
      let settled = false;
      settlement = settleSourceFixtures().then(() => {
        settled = true;
      });
      // A cancelled test is not permission to destroy still-owned compute.
      expect(await env.PROJECT_SANDBOX.getByName(id).inspectCompute()).toEqual({
        status: "available",
      });
      expect(settled).toBe(false);
      expect(continuations.size).toBe(1);
      resume.resolve();
      await settlement;
      expect(continuations.size).toBe(0);
      expect(await env.PROJECT_SANDBOX.getByName(id).inspectCompute()).toEqual({
        status: "cold",
      });
    } finally {
      resume.resolve();
      await work;
      await settlement;
    }
  });

  it("fences an admitted keepalive interrupted by explicit physical destruction", async () =>
    owned(async (stub, id) => {
      await runInDurableObject(
        rawNativeSandbox(stub),
        async (instance, state) => {
          if (!state.container) throw new Error("container missing");
          await state.storage.deleteAlarm();
          const container = state.container;
          const originalDestroy = container.destroy;
          const entered = Promise.withResolvers<void>();
          const resume = Promise.withResolvers<void>();
          container.destroy = async () => {
            entered.resolve();
            await resume.promise;
            return originalDestroy.call(container);
          };
          let destruction: Promise<void> | undefined;
          try {
            destruction = instance.destroyCompute({
              purpose: "owned_test_reset",
              correlationId: crypto.randomUUID(),
            });
            await entered.promise;
            // Real keepalive admission encounters the receiver's destruction fence.
            await instance.alarm();
          } finally {
            resume.resolve();
            try {
              await destruction;
            } finally {
              container.destroy = originalDestroy;
            }
          }
        },
      );
      await runInDurableObject(
        env.PROJECT_COORDINATOR.getByName(id),
        async (_instance, state) => {
          expect(
            (await state.storage.get<{ needsRecycle: boolean }>("lease-queue"))
              ?.needsRecycle,
          ).toBe(true);
          expect(await state.storage.get("admitted-effects")).toBeUndefined();
        },
      );
      expect(await stub.inspectCompute()).toEqual({ status: "cold" });
    }));

  it("verifies the actual SDK R2 object and rejects same-size corruption", async () =>
    owned(async (stub) => {
      const capture = await stub.backupSource(
        crypto.randomUUID(),
        Date.now() + 30_000,
      );
      const store = new SourceBackupStore(env.DEVELOPMENT_SOURCE_BACKUPS);
      const deadline = new OperationDeadline(30_000);
      const key = `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`;
      try {
        await expect(store.verify(capture.record, deadline)).resolves.toBe(
          true,
        );
        const object = await env.DEVELOPMENT_SOURCE_BACKUPS.get(key);
        if (!object || object.size > 1024 * 1024)
          throw new Error("fixture archive missing or unexpectedly large");
        const bytes = new Uint8Array(await object.arrayBuffer());
        const first = bytes[0];
        if (first === undefined) throw new Error("empty fixture archive");
        bytes[0] = first ^ 1;
        await env.DEVELOPMENT_SOURCE_BACKUPS.put(key, bytes);
        await expect(store.verify(capture.record, deadline)).resolves.toBe(
          false,
        );
      } finally {
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(key);
      }
    }));

  it(
    "commits dirty source, preserves clean HEAD, and restores exact local Git after physical replacement without EXDEV",
    async () =>
      owned(async (stub, id) => {
        await command(stub, [
          "sh",
          "-c",
          "printf 'ignored-secret\\n' > /workspace/project/.gitignore; printf source > /workspace/project/source; printf private > /workspace/project/ignored-secret; mkdir -p /workspace/project/nested/node_modules /workspace/project/.wrangler /workspace/project/.vite /workspace/project/.cache /workspace/project/dist /workspace/project/.data /workspace/project/.pnpm-store /workspace/project/.turbo; for d in nested/node_modules .wrangler .vite .cache dist .data .pnpm-store .turbo; do printf cache > /workspace/project/$d/cache; done; printf '#!/bin/sh\\n' > /workspace/project/executable; chmod 755 /workspace/project/executable; ln -s source /workspace/project/link; printf 'node_modules/\\n.wrangler/\\n.vite/\\n.cache/\\ndist/\\n.data/\\n.pnpm-store/\\n.turbo/\\n' >> /workspace/project/.gitignore",
        ]);
        const first = await stub.backupSource(
          crypto.randomUUID(),
          Date.now() + 30_000,
          "source proof",
        );
        const second = await stub.backupSource(
          crypto.randomUUID(),
          Date.now() + 30_000,
        );
        try {
          expect(second.commit_sha).toBe(first.commit_sha);
          expect(
            await command(stub, [
              "git",
              "-C",
              "/workspace/project",
              "rev-list",
              "--count",
              "HEAD",
            ]),
          ).toMatchObject({ stdout: "2\n" });
          const checkpointId = await coverNativeCapture(stub, first);
          await loseFixtureCompute(stub);
          const fresh = currentNativeSandbox(id);
          await fresh.ensureCompute();
          await fresh.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
          // Actual local Docker image regression: the fixed restore target is absent.
          expect(await fresh.exists("/workspace/project")).toEqual({
            exists: false,
          });
          const noGitHub = vi.fn(() => {
            throw new Error("GitHub forbidden");
          });
          const internal = new Proxy(fresh, {
            get(target, key) {
              if (key === "configureGitAccess") return noGitHub;
              const value = Reflect.get(target, key);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
          const source = {
            branch: "vibeeasy/dev",
            databaseEnabled: true,
            accountsEnabled: false,
            template: {
              versionId: BASIC_VERSION_ID,
              sourceRef: BASIC_SOURCE_REF,
              bootstrapAllowed: false,
            },
            checkpoint: {
              record: first.record,
              commitSha: first.commit_sha,
              checkpointId,
            },
          };
          await new WorkspaceManager().prepare(internal, source, {
            deadline: new OperationDeadline(30_000),
          });
          expect(noGitHub).not.toHaveBeenCalled();
          await fresh.verifySource(first.commit_sha, Date.now() + 20_000);
          await evictDurableObject(rawNativeSandbox(fresh));
          const recovered = currentNativeSandbox(id);
          // Lost response/restart recovery inspects, rather than overwrites an existing root.
          await recovered.verifySource(first.commit_sha, Date.now() + 20_000);
          await expect(
            recovered.restoreSource(
              first.record,
              first.commit_sha,
              Date.now() + 20_000,
            ),
          ).rejects.toThrow();
          await command(recovered, [
            "sh",
            "-c",
            'cd /workspace/project; test -d .git; test -x executable; test -L link; test "$(cat link)" = source; test -z "$(git remote)"; test -z "$(git status --porcelain)"; test "$(git log -1 --format=%s)" = \'source proof\'; test ! -e ignored-secret; for d in nested/node_modules .wrangler .vite .cache dist .data .pnpm-store .turbo; do test ! -e $d || exit 1; done; printf edited > source; git diff -- source | grep \'^+edited\'; git status --porcelain | grep \'source\'',
          ]);
        } finally {
          for (const capture of [first, second])
            await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
              `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`,
            );
        }
      }),
    60_000,
  );

  for (const mutation of ["dirty", "head"] as const) {
    it(`rejects and deletes a completed backup when ${mutation} changes during capture`, async () =>
      owned(async (stub, id, signal) => {
        await command(stub, [
          "sh",
          "-c",
          "printf before > /workspace/project/source",
        ]);
        let objectKey = "";
        const operationId = crypto.randomUUID();
        try {
          await runInDurableObject(
            rawNativeSandbox(stub),
            async (instance, state) => {
              if (!state.container) throw new Error("container missing");
              const untrace = traceSourceExec(state.container);
              // Decorate the production instance: retain its tracked helper exit.
              // The mutation still occurs after multipart completion and before Git
              // post-verification, without an unbounded raw test exec.
              const backups: DirectoryBackup = Reflect.get(
                instance,
                "sourceBackups",
              );
              const originalBackup = backups.backup;
              const originalDelete = backups.delete;
              backups.backup = async (...args) => {
                const record = await nativePhase("SDK backup", () =>
                  originalBackup.apply(backups, args),
                );
                objectKey = `${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`;
                signal.throwIfAborted();
                await nativePhase("injected mutation", () =>
                  command(instance, [
                    "sh",
                    "-c",
                    mutation === "dirty"
                      ? "printf changed > /workspace/project/source"
                      : "cd /workspace/project; printf changed > source; git add -A; git -c user.name=Proof -c user.email=proof@example.com commit -m concurrent",
                  ]),
                );
                return record;
              };
              backups.delete = (...args) =>
                nativePhase("exact rejected object delete", () =>
                  originalDelete.apply(backups, args),
                );
              try {
                await expect(
                  nativePhase("capture perform settlement", () =>
                    instance.perform(nativeLeaseToken(id), "backupSource", [
                      operationId,
                      Date.now() + 30_000,
                    ]),
                  ),
                ).rejects.toThrow();
              } finally {
                backups.backup = originalBackup;
                backups.delete = originalDelete;
                untrace();
              }
            },
          );
          expect(await stub.inspectSourceBackup(operationId)).toEqual({
            status: "failed",
          });
          await runInDurableObject(
            env.PROJECT_COORDINATOR.getByName(id),
            async (_instance, state) => {
              expect(
                (
                  await state.storage.get<{ needsRecycle: boolean }>(
                    "lease-queue",
                  )
                )?.needsRecycle,
              ).not.toBe(true);
            },
          );
          expect(objectKey).not.toBe("");
          expect(
            await env.DEVELOPMENT_SOURCE_BACKUPS.head(objectKey),
          ).toBeNull();
          await expect(
            stub.backupSource(operationId, Date.now() + 20_000),
          ).rejects.toThrow();
        } finally {
          if (objectKey)
            await nativePhase("exact source object cleanup", () =>
              env.DEVELOPMENT_SOURCE_BACKUPS.delete(objectKey),
            );
        }
      }));
  }

  it("inspects a restore whose completed provider response was lost without requesting destructive recycle", async () =>
    owned(async (stub, id) => {
      const observations: Array<{ phase: string; recycle: boolean }> = [];
      const inspectRecycle = async (phase: string) => {
        const recycle = await runInDurableObject(
          env.PROJECT_COORDINATOR.getByName(id),
          async (_instance, state) => {
            const lease = await state.storage.get<{ needsRecycle: boolean }>(
              "lease-queue",
            );
            return lease?.needsRecycle === true;
          },
        );
        observations.push({ phase, recycle });
        console.info(`[native source state] ${phase}: recycle=${recycle}`);
      };
      await inspectRecycle("before capture");
      await command(stub, [
        "sh",
        "-c",
        "printf retained > /workspace/project/source",
      ]);
      const capture = await stub.backupSource(
        crypto.randomUUID(),
        Date.now() + 30_000,
      );
      try {
        await inspectRecycle("after capture");
        // End the fixture keepalive before deliberately replacing compute.
        // Destruction under an active hold exercises interruption fencing.
        expect(
          await nativePhase("replacement release hold", () =>
            stub.releaseWork(nativeLeaseToken(id)),
          ),
        ).toBe(true);
        const checkpointId = await coverNativeCapture(stub, capture);
        await nativePhase("replacement physical destroy", () =>
          loseFixtureCompute(stub),
        );
        await inspectRecycle("after physical destroy");
        expect(
          observations.every((value) => !value.recycle),
          JSON.stringify(observations),
        ).toBe(true);
        const fresh = currentNativeSandbox(id);
        await fresh.ensureCompute();
        await fresh.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
        await inspectRecycle("before restore");
        await runInDurableObject(
          rawNativeSandbox(fresh),
          async (instance, state) => {
            if (!state.container) throw new Error("container missing");
            const backups: DirectoryBackup = Reflect.get(
              instance,
              "sourceBackups",
            );
            const originalRestore = backups.restore;
            const restore = originalRestore.bind(backups);
            backups.restore = async (...args) => {
              await nativePhase("SDK restore", () => restore(...args));
              throw new Error("owned lost completed restore response");
            };
            try {
              await expect(
                instance
                  .perform(nativeLeaseToken(id), "restoreSource", [
                    capture.record,
                    capture.commit_sha,
                    Date.now() + 30_000,
                  ])
                  .catch((error) => {
                    console.info(
                      `[native source state] restore rejection: settled=${Reflect.get(instance, "settledSourceFailures").has(error)}`,
                    );
                    throw error;
                  }),
              ).rejects.toThrow("owned lost completed restore response");
            } finally {
              backups.restore = originalRestore;
            }
          },
        );
        await inspectRecycle("after restore rejection");
        const noRestore = vi.fn(() => {
          throw Error("Restore must not repeat");
        });
        const reconcile = new Proxy(fresh, {
          get(target, key) {
            if (key === "restoreSource" || key === "configureGitAccess")
              return noRestore;
            const value = Reflect.get(target, key);
            return typeof value === "function" ? value.bind(target) : value;
          },
        });
        await new WorkspaceManager().prepare(
          reconcile,
          {
            branch: "vibeeasy/dev",
            databaseEnabled: true,
            accountsEnabled: false,
            template: {
              versionId: BASIC_VERSION_ID,
              sourceRef: BASIC_SOURCE_REF,
              bootstrapAllowed: false,
            },
            checkpoint: {
              record: capture.record,
              commitSha: capture.commit_sha,
              checkpointId,
            },
          },
          { deadline: new OperationDeadline(30_000) },
        );
        expect(noRestore).not.toHaveBeenCalled();
        await inspectRecycle("after source verification");
        await runInDurableObject(
          env.PROJECT_COORDINATOR.getByName(id),
          async (_instance, state) => {
            expect(
              (
                await state.storage.get<{ needsRecycle: boolean }>(
                  "lease-queue",
                )
              )?.needsRecycle,
              JSON.stringify(observations),
            ).not.toBe(true);
          },
        );
        await command(fresh, [
          "sh",
          "-c",
          'test "$(cat /workspace/project/source)" = retained',
        ]);
      } finally {
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
          `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`,
        );
      }
    }));

  it("rejects tracked generated or newly ignored source before publishing a backup", async () =>
    owned(async (stub, id) => {
      const earlierOperationId = crypto.randomUUID();
      const earlier = await stub.backupSource(
        earlierOperationId,
        Date.now() + 30_000,
      );
      const key = `${SOURCE_BACKUP_STORAGE.prefix}${earlier.record.id}.tar.zst`;
      try {
        const before = await env.DEVELOPMENT_SOURCE_BACKUPS.head(key);
        expect(before).not.toBeNull();
        const store = new SourceBackupStore(env.DEVELOPMENT_SOURCE_BACKUPS);
        expect(
          await store.verify(earlier.record, new OperationDeadline(30_000)),
        ).toBe(true);
        await command(stub, [
          "sh",
          "-c",
          "mkdir /workspace/project/dist; printf generated > /workspace/project/dist/output",
        ]);
        const operationId = crypto.randomUUID();
        await runInDurableObject(rawNativeSandbox(stub), async (instance) => {
          const backups: DirectoryBackup = Reflect.get(
            instance,
            "sourceBackups",
          );
          const original = backups.backup;
          const backup = vi.fn(original.bind(backups));
          backups.backup = backup;
          try {
            await expect(
              instance.perform(nativeLeaseToken(id), "backupSource", [
                operationId,
                Date.now() + 30_000,
              ]),
            ).rejects.toThrow();
            expect(backup).not.toHaveBeenCalled();
          } finally {
            backups.backup = original;
          }
        });
        expect(await stub.inspectSourceBackup(operationId)).toEqual({
          status: "pending",
        });
        expect(await stub.inspectSourceBackup(earlierOperationId)).toEqual({
          status: "ready",
          ...earlier,
        });
        expect(await env.DEVELOPMENT_SOURCE_BACKUPS.head(key)).toEqual(before);
        expect(
          await store.verify(earlier.record, new OperationDeadline(30_000)),
        ).toBe(true);
      } finally {
        await nativePhase("exact source object cleanup", () =>
          env.DEVELOPMENT_SOURCE_BACKUPS.delete(key),
        );
      }
    }));

  it("rejects wrong Git identity after restore and preserves the complete target for inspection", async () =>
    owned(async (stub, id) => {
      const capture = await stub.backupSource(
        crypto.randomUUID(),
        Date.now() + 30_000,
      );
      try {
        await stub.destroyCompute({
          purpose: "owned_test_reset",
          correlationId: crypto.randomUUID(),
        });
        const fresh = currentNativeSandbox(id);
        await fresh.ensureCompute();
        await fresh.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
        await expect(
          fresh.restoreSource(
            capture.record,
            "f".repeat(40),
            Date.now() + 30_000,
          ),
        ).rejects.toThrow();
        await fresh.verifySource(capture.commit_sha, Date.now() + 20_000);
        await runInDurableObject(
          env.PROJECT_COORDINATOR.getByName(id),
          async (_instance, state) => {
            expect(
              (
                await state.storage.get<{ needsRecycle: boolean }>(
                  "lease-queue",
                )
              )?.needsRecycle,
            ).not.toBe(true);
          },
        );
        await expect(
          fresh.restoreSource(
            capture.record,
            capture.commit_sha,
            Date.now() + 20_000,
          ),
        ).rejects.toThrow();
      } finally {
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
          `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`,
        );
      }
    }));

  it(
    "proves SDK cancellation before verification leaves target unchanged and after acknowledgement completes replacement",
    async () =>
      owned(async (stub) => {
        await command(stub, [
          "sh",
          "-c",
          "printf replacement > /workspace/project/source; mkdir /workspace/cancel-proof; printf original > /workspace/cancel-proof/source",
        ]);
        const capture = await stub.backupSource(
          crypto.randomUUID(),
          Date.now() + 30_000,
        );
        try {
          await runInDurableObject(
            rawNativeSandbox(stub),
            async (_instance, state) => {
              if (!state.container) throw new Error("container missing");
              const container = state.container;
              // Pre-verification: abort when the real shim reports its verified
              // download, before the SDK can acknowledge the atomic replacement.
              const before = new AbortController();
              let helperExit: Promise<number> | undefined;
              const pre = new DirectoryBackup(
                {
                  exec: async (argv, options) => {
                    const process = await container.exec(argv, options);
                    helperExit = process.exitCode;
                    if (!process.stdout) throw new Error("stdout missing");
                    let controlText = "";
                    const stdout = new Proxy(process.stdout, {
                      get(target, property) {
                        if (property === "getReader")
                          return () => {
                            const reader = target.getReader();
                            return new Proxy(reader, {
                              get(target, property) {
                                if (property === "read")
                                  return async () => {
                                    const result = await target.read();
                                    if (result.value)
                                      controlText += new TextDecoder().decode(
                                        result.value,
                                      );
                                    if (controlText.includes('"verified"'))
                                      before.abort(
                                        new Error("owned before verification"),
                                      );
                                    return result;
                                  };
                                const value = Reflect.get(
                                  target,
                                  property,
                                  target,
                                );
                                return typeof value === "function"
                                  ? value.bind(target)
                                  : value;
                              },
                            });
                          };
                        const value = Reflect.get(target, property, target);
                        return typeof value === "function"
                          ? value.bind(target)
                          : value;
                      },
                    });
                    return {
                      stdin: process.stdin,
                      stdout,
                      stderr: process.stderr,
                      exitCode: process.exitCode,
                      pid: process.pid,
                      isPty: process.isPty,
                      output: () => process.output(),
                      kill: (signal) => process.kill(signal),
                      resize: (cols, rows) => process.resize(cols, rows),
                    };
                  },
                  interceptOutboundHttp: (host, handler) =>
                    container.interceptOutboundHttp(host, handler),
                },
                state.exports.DirectoryBackupGateway,
                SOURCE_BACKUP_STORAGE,
              );
              await expect(
                pre.restore(capture.record, {
                  dir: "/workspace/cancel-proof",
                  signal: before.signal,
                }),
              ).rejects.toThrow("owned before verification");
              await helperExit;
              const read = await container.exec([
                "cat",
                "/workspace/cancel-proof/source",
              ]);
              expect(
                new TextDecoder().decode((await read.output()).stdout),
              ).toBe("original");
              // Post-verification: the second stdin acknowledgement authorizes the
              // atomic rename. Abort immediately after writing it to the real shim.
              const after = new AbortController();
              let acknowledgements = 0;
              const post = new DirectoryBackup(
                {
                  exec: async (argv, options) => {
                    const process = await container.exec(argv, options);
                    if (!process.stdin) throw new Error("stdin missing");
                    const stdin = new Proxy(process.stdin, {
                      get(target, property) {
                        if (property === "getWriter")
                          return () => {
                            const writer = target.getWriter();
                            return new Proxy(writer, {
                              get(target, property) {
                                if (property === "write")
                                  return async (chunk: Uint8Array) => {
                                    await target.write(chunk);
                                    if (++acknowledgements === 2)
                                      after.abort(
                                        new Error("owned after verification"),
                                      );
                                  };
                                const value = Reflect.get(
                                  target,
                                  property,
                                  target,
                                );
                                return typeof value === "function"
                                  ? value.bind(target)
                                  : value;
                              },
                            });
                          };
                        const value = Reflect.get(target, property, target);
                        return typeof value === "function"
                          ? value.bind(target)
                          : value;
                      },
                    });
                    return {
                      stdin,
                      stdout: process.stdout,
                      stderr: process.stderr,
                      exitCode: process.exitCode,
                      pid: process.pid,
                      isPty: process.isPty,
                      output: () => process.output(),
                      kill: (signal) => process.kill(signal),
                      resize: (cols, rows) => process.resize(cols, rows),
                    };
                  },
                  interceptOutboundHttp: (host, handler) =>
                    container.interceptOutboundHttp(host, handler),
                },
                state.exports.DirectoryBackupGateway,
                SOURCE_BACKUP_STORAGE,
              );
              await post.restore(capture.record, {
                dir: "/workspace/cancel-proof",
                signal: after.signal,
              });
              expect(acknowledgements).toBe(2);
              expect(after.signal.aborted).toBe(true);
              const replaced = await container.exec([
                "cat",
                "/workspace/cancel-proof/source",
              ]);
              expect(
                new TextDecoder().decode((await replaced.output()).stdout),
              ).toBe("replacement");
              // The pinned image's tooling is deliberately image-layer. Linux must
              // reject that replacement, while fixed Project-root restore succeeds.
              const backups = new DirectoryBackup(
                container,
                state.exports.DirectoryBackupGateway,
                SOURCE_BACKUP_STORAGE,
              );
              await expect(
                backups.restore(capture.record, {
                  dir: "/opt/vibeeasy-runtime",
                }),
              ).rejects.toSatisfy(
                (error) => SandboxFileError.is(error) && error.code === "EXDEV",
              );
              const preserved = await container.exec(
                ["test", "-f", "/opt/vibeeasy-runtime/process-supervisor.mjs"],
                { stdout: "ignore", stderr: "ignore" },
              );
              expect(await preserved.exitCode).toBe(0);
            },
          );
        } finally {
          await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
            `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`,
          );
        }
      }),
    60_000,
  );

  it("retains the exact completed record across lost return, DO restart and physical destruction", async () =>
    owned(async (stub, id) => {
      await command(stub, [
        "sh",
        "-c",
        "mkdir -p /workspace/project/.git /workspace/project/node_modules; printf history > /workspace/project/.git/proof; printf source > /workspace/project/proof; printf private > /workspace/project/ignored; printf 'ignored\\nnode_modules/\\n' > /workspace/project/.gitignore; printf cache > /workspace/project/node_modules/cache",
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
      ).toEqual({ record: receipt.record, commit_sha: receipt.commit_sha });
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
            backups
              .backup({ dir: "/workspace/project" })
              .then((record) => ({ record, commit_sha: "a".repeat(40) })),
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
              active
                .backup({
                  dir: "/workspace/project",
                  signal: controller.signal,
                })
                .then((record) => ({ record, commit_sha: "a".repeat(40) })),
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
      const { record } = await stub.backupSource(
        operationId,
        Date.now() + 20_000,
      );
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

describe("immutable template bootstrap with real native Git", () => {
  const source = {
    branch: "vibeeasy/dev",
    databaseEnabled: true,
    accountsEnabled: false,
    template: {
      versionId: BASIC_VERSION_ID,
      sourceRef: BASIC_SOURCE_REF,
      bootstrapAllowed: true,
      continuityBootstrapAllowed: true,
    },
  };
  function fresh(work: (stub: Stub, nativeStub: Stub) => Promise<void>) {
    const signal = fixtureSignal;
    return trackSourceFixture(async () => {
      const id = crypto.randomUUID();
      fixtureSignals.set(id, signal);
      let untrace = () => {};
      try {
        const stub = await leasedNativeSandbox(id, signal);
        const observed = new Proxy(stub, {
          get(target, property) {
            const value = Reflect.get(target, property);
            const phases: Record<string, string> = {
              runCommand: "template command",
              writeFile: "template file write",
              readFile: "template file read",
              exists: "template path inspection",
              mkdir: "template directory admission",
              readSource: "template source read",
              writeSource: "template source write",
            };
            const phase = typeof property === "string" && phases[property];
            return phase && typeof value === "function"
              ? (...args: unknown[]) =>
                  nativePhase(phase, async () =>
                    Reflect.apply(value, target, args),
                  )
              : typeof value === "function"
                ? value.bind(target)
                : value;
          },
        });
        await nativePhase("template fixture compute start", () =>
          stub.ensureCompute(),
        );
        await nativePhase("template fixture hold", () =>
          stub.holdWork(nativeLeaseToken(id), Date.now() + 90_000),
        );
        await runInDurableObject(
          rawNativeSandbox(stub),
          async (_instance, state) => {
            if (!state.container) throw new Error("container missing");
            untrace = traceSourceExec(state.container);
          },
        );
        await nativePhase("template fixture body", () => work(observed, stub));
      } finally {
        untrace();
        try {
          await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
            purpose: "owned_test_reset",
            correlationId: crypto.randomUUID(),
          });
        } finally {
          fixtureSignals.delete(id);
        }
      }
    });
  }
  it("bootstraps the exact offline template and recovers interrupted staging", async () =>
    fresh(async (stub) => {
      let writes = 0;
      const interrupted = new Proxy(stub, {
        get(target, property) {
          if (property === "writeFile")
            return async (...args: Parameters<Stub["writeFile"]>) => {
              if (++writes === 3) throw new Error("injected interruption");
              return target.writeFile(...args);
            };
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      await expect(
        bootstrapTemplate(
          interrupted,
          source,
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toThrow("injected interruption");
      expect(await stub.exists("/workspace/project")).toEqual({
        exists: false,
      });
      const noGitHub = vi.fn(() => {
        throw new Error("GitHub unavailable");
      });
      const offline = new Proxy(stub, {
        get(target, property) {
          if (property === "configureGitAccess") return noGitHub;
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const manager = new WorkspaceManager();
      // No dependencies requested; materialization itself has no network requirement.
      await manager.prepare(offline, source, {
        deadline: new OperationDeadline(30_000),
      });
      expect(noGitHub).not.toHaveBeenCalled();
      expect(
        await command(stub, [
          "git",
          "-C",
          "/workspace/project",
          "branch",
          "--show-current",
        ]),
      ).toMatchObject({ stdout: "vibeeasy/dev\n" });
      const first = await command(stub, [
        "git",
        "-C",
        "/workspace/project",
        "rev-parse",
        "HEAD",
      ]);
      if (first.kind !== "result") throw new Error("HEAD missing");
      expect(first.stdout.trim()).toMatch(/^[a-f0-9]{40}$/);
      expect(
        await command(stub, [
          "git",
          "-C",
          "/workspace/project",
          "status",
          "--porcelain",
          "--untracked-files=all",
        ]),
      ).toMatchObject({ stdout: "" });
      expect(
        await command(stub, ["git", "-C", "/workspace/project", "remote"]),
      ).toMatchObject({ stdout: "" });
      expect(
        new TextDecoder().decode(
          (await stub.readSource(
            "/workspace/project/src/client/App.tsx",
            8192,
            Date.now() + 10_000,
          )) ?? undefined,
        ),
      ).toBe(
        templateSource(BASIC_VERSION_ID, BASIC_SOURCE_REF).files[
          "src/client/App.tsx"
        ],
      );
    }));

  it("preserves unsaved template source during repeated preparation", async () =>
    fresh(async (stub) => {
      const noGitHub = vi.fn(() => {
        throw new Error("GitHub unavailable");
      });
      const offline = new Proxy(stub, {
        get(target, property) {
          if (property === "configureGitAccess") return noGitHub;
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      const manager = new WorkspaceManager();
      await manager.prepare(offline, source, {
        deadline: new OperationDeadline(30_000),
      });
      const dbRestore = vi.fn(() => {
        throw new Error("No remote source observation allowed");
      });
      await stub.writeSource(
        "/workspace/project/unsaved.txt",
        new TextEncoder().encode("keep edits"),
        Date.now() + 10_000,
      );
      await manager.prepare(offline, source, {
        deadline: new OperationDeadline(30_000),
        restoreDevelopmentDb: dbRestore,
      });
      expect(dbRestore).not.toHaveBeenCalled();
      expect(
        new TextDecoder().decode(
          (await stub.readSource(
            "/workspace/project/unsaved.txt",
            8192,
            Date.now() + 10_000,
          )) ?? undefined,
        ),
      ).toBe("keep edits");
      expect(noGitHub).not.toHaveBeenCalled();
    }));

  for (const [versionId, sourceRef, testTimeout] of [
    [APP_VERSION_ID, APP_SOURCE_REF, 60_000],
    [BASIC_VERSION_ID, BASIC_SOURCE_REF, 60_000],
    [SOURCE_ONLY_ACCEPTANCE_VERSION_ID, SOURCE_ONLY_ACCEPTANCE_REF, 60_000],
  ] as const) {
    it(
      `produces deterministic exact template Git across rematerialization: ${versionId}`,
      async () =>
        fresh(async (stub, nativeStub) => {
          const selectedSource = {
            ...source,
            template: { ...source.template, versionId, sourceRef },
          };
          const noGitHub = vi.fn(() => {
            throw new Error("GitHub unavailable");
          });
          const offline = new Proxy(stub, {
            get(target, property) {
              if (property === "configureGitAccess") return noGitHub;
              const value = Reflect.get(target, property);
              return typeof value === "function" ? value.bind(target) : value;
            },
          });
          await bootstrapTemplate(
            offline,
            selectedSource,
            DEFAULT_RUNTIME_CONFIG.workspace,
            new OperationDeadline(30_000),
          );
          const first = await command(stub, [
            "git",
            "-C",
            "/workspace/project",
            "rev-parse",
            "HEAD",
          ]);
          if (first.kind !== "result") throw new Error("HEAD missing");
          expect(first).toMatchObject({
            stdout: `${templateSource(versionId, sourceRef).initialSha}\n`,
          });
          await fixtureCommand(nativeStub, [
            "mv",
            "-T",
            "/workspace/project",
            "/workspace/retained",
          ]);
          await bootstrapTemplate(
            offline,
            selectedSource,
            DEFAULT_RUNTIME_CONFIG.workspace,
            new OperationDeadline(30_000),
          );
          expect(
            await command(stub, [
              "git",
              "-C",
              "/workspace/project",
              "rev-parse",
              "HEAD",
            ]),
          ).toMatchObject({ stdout: first.stdout });
          expect(noGitHub).not.toHaveBeenCalled();
        }),
      // Two complete materializations retain independent 30s operation bounds.
      // Each supported template retains its existing materialization bounds.
      testTimeout,
    );
  }

  it("preserves an existing unprepared workspace and a target appearing at promotion", async () =>
    fresh(async (stub, nativeStub) => {
      await stub.mkdir("/workspace/project");
      await stub.writeFile(
        "/workspace/project/unsaved",
        new TextEncoder().encode("keep"),
        Date.now() + 10_000,
      );
      await expect(
        bootstrapTemplate(
          stub,
          source,
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(
        new TextDecoder().decode(
          (await stub.readFile(
            "/workspace/project/unsaved",
            32,
            Date.now() + 10_000,
          )) ?? undefined,
        ),
      ).toBe("keep");
      await fixtureCommand(nativeStub, [
        "mv",
        "-T",
        "/workspace/project",
        "/workspace/retained",
      ]);
      const raced = new Proxy(stub, {
        get(target, property) {
          if (property === "promoteTemplateStaging")
            return async (
              ...args: Parameters<Stub["promoteTemplateStaging"]>
            ) => {
              await target.mkdir("/workspace/project");
              return target.promoteTemplateStaging(...args);
            };
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      await expect(
        bootstrapTemplate(
          raced,
          source,
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(
        await stub.exists("/workspace/.vibeeasy-template-staging/.git"),
      ).toEqual({ exists: true });
      expect(await stub.exists("/workspace/project/.git")).toEqual({
        exists: false,
      });
      expect(
        await command(stub, ["test", "-d", "/workspace/project"]),
      ).toMatchObject({ exit_code: 0 });
    }));

  it("inspects an unknown completed commit before an explicit bootstrap retry", async () =>
    fresh(async (stub) => {
      let commitCalls = 0;
      let promoteCalls = 0;
      let loseCommit = true;
      const uncertain = new Proxy(stub, {
        get(target, property) {
          if (property === "promoteTemplateStaging")
            return async (
              ...args: Parameters<Stub["promoteTemplateStaging"]>
            ) => {
              promoteCalls++;
              return target.promoteTemplateStaging(...args);
            };
          if (property === "runCommand")
            return async (input: Parameters<Stub["runCommand"]>[0]) => {
              const result = await target.runCommand(input);
              if (input.argv.includes("commit")) {
                commitCalls++;
                if (loseCommit && result.kind === "result")
                  return { ...result, execution_outcome: "unknown" as const };
              }
              return result;
            };
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      await expect(
        bootstrapTemplate(
          uncertain,
          source,
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
      expect(commitCalls).toBe(1);
      expect(promoteCalls).toBe(0);
      expect(await stub.exists("/workspace/project")).toEqual({
        exists: false,
      });
      // This fixture lost a known completed reply. Inspect before its explicit
      // retry; real unknown native work remains fenced by the coordinator.
      expect(
        await command(stub, [
          "git",
          "-C",
          "/workspace/.vibeeasy-template-staging",
          "rev-parse",
          "HEAD",
        ]),
      ).toMatchObject({
        stdout: `${templateSource(BASIC_VERSION_ID, BASIC_SOURCE_REF).initialSha}\n`,
      });
      loseCommit = false;
      await bootstrapTemplate(
        uncertain,
        source,
        DEFAULT_RUNTIME_CONFIG.workspace,
        new OperationDeadline(30_000),
      );
      expect(commitCalls).toBe(2);
      expect(promoteCalls).toBe(1);
      expect(
        await command(stub, [
          "git",
          "-C",
          "/workspace/project",
          "rev-parse",
          "HEAD",
        ]),
      ).toMatchObject({
        stdout: `${templateSource(BASIC_VERSION_ID, BASIC_SOURCE_REF).initialSha}\n`,
      });
    }));

  it("inspects a lost completed promotion without replay and preserves unsaved source", async () =>
    fresh(async (stub) => {
      let commitCalls = 0;
      let promoteCalls = 0;
      const uncertain = new Proxy(stub, {
        get(target, property) {
          if (property === "promoteTemplateStaging")
            return async (
              ...args: Parameters<Stub["promoteTemplateStaging"]>
            ) => {
              await target.promoteTemplateStaging(...args);
              promoteCalls++;
              throw new Error("promotion response lost");
            };
          if (property === "runCommand")
            return async (input: Parameters<Stub["runCommand"]>[0]) => {
              const result = await target.runCommand(input);
              if (input.argv.includes("commit")) commitCalls++;
              return result;
            };
          const value = Reflect.get(target, property);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
      await expect(
        bootstrapTemplate(
          uncertain,
          source,
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "execution.outcome_unknown" });
      expect(commitCalls).toBe(1);
      expect(promoteCalls).toBe(1);
      await stub.writeSource(
        "/workspace/project/unsaved",
        new TextEncoder().encode("retain"),
        Date.now() + 10_000,
      );
      await bootstrapTemplate(
        uncertain,
        source,
        DEFAULT_RUNTIME_CONFIG.workspace,
        new OperationDeadline(30_000),
      );
      expect(commitCalls).toBe(1);
      expect(promoteCalls).toBe(1);
      expect(
        new TextDecoder().decode(
          (await stub.readSource(
            "/workspace/project/unsaved",
            32,
            Date.now() + 10_000,
          )) ?? undefined,
        ),
      ).toBe("retain");
    }));

  it("never replaces checkpoint recovery with a template", async () =>
    fresh(async (stub) => {
      await expect(
        bootstrapTemplate(
          stub,
          {
            ...source,
            template: { ...source.template, bootstrapAllowed: false },
          },
          DEFAULT_RUNTIME_CONFIG.workspace,
          new OperationDeadline(30_000),
        ),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(await stub.exists("/workspace/project")).toEqual({
        exists: false,
      });
    }));
});

for (const savedB of [false, true]) {
  it(
    `checkpoint continuity ${savedB ? "recovers verified saved B" : "blocks older A after unsaved B loss"} with actual source and R2 bytes`,
    async () =>
      owned(async (stub, id) => {
        const captures: Awaited<ReturnType<Stub["backupSource"]>>[] = [];
        try {
          await command(stub, [
            "sh",
            "-c",
            "printf A > /workspace/project/tracked; printf delete-me > /workspace/project/deleted",
          ]);
          const a = await stub.backupSource(
            crypto.randomUUID(),
            Date.now() + 30_000,
          );
          captures.push(a);
          await coverNativeCapture(stub, a);
          await command(stub, [
            "sh",
            "-c",
            "printf B > /workspace/project/tracked; printf added-B > /workspace/project/added; rm /workspace/project/deleted",
          ]);
          const selected = savedB
            ? await stub.backupSource(crypto.randomUUID(), Date.now() + 30_000)
            : a;
          let checkpointId: string | undefined;
          if (savedB) {
            captures.push(selected);
            expect(selected.commit_sha).not.toBe(a.commit_sha);
            expect(selected.record.sha256).not.toBe(a.record.sha256);
            expect(
              await new SourceBackupStore(
                env.DEVELOPMENT_SOURCE_BACKUPS,
              ).verify(selected.record, new OperationDeadline(10_000)),
            ).toBe(true);
            checkpointId = await coverNativeCapture(stub, selected);
          }
          await loseFixtureCompute(stub);
          await evictDurableObject(rawNativeSandbox(stub));
          const fresh = currentNativeSandbox(id);
          const source = {
            branch: "vibeeasy/dev",
            databaseEnabled: false,
            accountsEnabled: false,
            template: {
              versionId: BASIC_VERSION_ID,
              sourceRef: BASIC_SOURCE_REF,
              bootstrapAllowed: false,
            },
            checkpoint: {
              record: selected.record,
              commitSha: selected.commit_sha,
              checkpointId,
            },
          };
          const manager = new WorkspaceManager();
          if (!savedB) {
            const recover = vi.fn(async () => source);
            await expect(
              manager.prepareLocalCheckpoint(
                fresh,
                source,
                undefined,
                new OperationDeadline(30_000),
                undefined,
                recover,
              ),
            ).rejects.toMatchObject({
              code: "workspace.source_continuity_unknown",
            });
            expect(recover).not.toHaveBeenCalled();
            expect(await fresh.inspectCompute()).toEqual({ status: "cold" });
          } else {
            await fresh.admitSourceContinuity(
              false,
              {
                ...selected.record,
                commitSha: selected.commit_sha,
                checkpointId,
              },
              Date.now() + 10_000,
            );
            await fresh.holdWork(nativeLeaseToken(id), Date.now() + 90_000);
            await manager.prepare(fresh, source, {
              deadline: new OperationDeadline(30_000),
            });
            const read = (path: string) =>
              fresh.readSource(
                `/workspace/project/${path}`,
                1024,
                Date.now() + 10_000,
              );
            expect(
              new TextDecoder().decode(
                (await read("tracked")) ?? new Uint8Array(),
              ),
            ).toBe("B");
            expect(
              new TextDecoder().decode(
                (await read("added")) ?? new Uint8Array(),
              ),
            ).toBe("added-B");
            expect(await read("deleted")).toBeNull();
            await fresh.verifySource(selected.commit_sha, Date.now() + 10_000);
            const b = await fresh.backupSource(
              crypto.randomUUID(),
              Date.now() + 30_000,
            );
            captures.push(b);
            expect(b.commit_sha).toBe(selected.commit_sha);
            expect(
              await new SourceBackupStore(
                env.DEVELOPMENT_SOURCE_BACKUPS,
              ).verify(b.record, new OperationDeadline(10_000)),
            ).toBe(true);
          }
        } finally {
          for (const capture of captures)
            await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
              `${SOURCE_BACKUP_STORAGE.prefix}${capture.record.id}.tar.zst`,
            );
        }
      }),
    60_000,
  );
}

it(
  "checkpoint continuity refuses same-generation root loss without restoring an older archive",
  async () =>
    owned(async (stub) => {
      await command(stub, [
        "sh",
        "-c",
        "printf A > /workspace/project/tracked",
      ]);
      const saved = await stub.backupSource(
        crypto.randomUUID(),
        Date.now() + 30_000,
      );
      try {
        const checkpointId = await coverNativeCapture(stub, saved);
        const generation = await stub.inspectGeneration(Date.now() + 10_000);
        await command(stub, [
          "sh",
          "-c",
          "printf B > /workspace/project/tracked; rm -rf /workspace/project /workspace/.vibeeasy-prepared.json",
        ]);
        expect(await stub.inspectGeneration(Date.now() + 10_000)).toBe(
          generation,
        );
        await expect(
          new WorkspaceManager().prepare(
            stub,
            {
              branch: "vibeeasy/dev",
              databaseEnabled: false,
              accountsEnabled: false,
              template: {
                versionId: BASIC_VERSION_ID,
                sourceRef: BASIC_SOURCE_REF,
                bootstrapAllowed: false,
              },
              checkpoint: {
                checkpointId,
                record: saved.record,
                commitSha: saved.commit_sha,
              },
            },
            { deadline: new OperationDeadline(30_000) },
          ),
        ).rejects.toMatchObject({
          code: "workspace.source_continuity_unknown",
        });
        expect(await stub.exists("/workspace/project")).toEqual({
          exists: false,
        });
        expect(await stub.inspectCompute()).toEqual({ status: "available" });
      } finally {
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(
          `${SOURCE_BACKUP_STORAGE.prefix}${saved.record.id}.tar.zst`,
        );
      }
    }),
  60_000,
);
