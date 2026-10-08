import { env } from "cloudflare:workers";
import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { describe, expect, inject, it } from "vitest";
import { R2DevelopmentDbSnapshotStore } from "../../../src/development-db-snapshots/r2-store.js";
import { accountRequest } from "../../../src/project-accounts/protocol.js";
import { deriveGeneratedAppAuthSecret } from "../../../src/projects/generated-app-auth-secret.js";
import {
  APP_SOURCE_REF,
  APP_VERSION_ID,
  SOURCE_ONLY_ACCEPTANCE_REF,
  SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
  STARTER_SOURCE_REF,
  STARTER_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import { SandboxDevelopmentDbImporter } from "../../../src/sandbox/development-db-import.js";
import { SandboxDevelopmentDbSnapshotRuntime } from "../../../src/sandbox/development-db-snapshots.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
import { applyLocalD1Migrations } from "../../../src/sandbox/local-d1.js";
import {
  LOCAL_D1_PERSIST_PATH,
  PROJECT_DIR,
  quiesceDevServer,
  runCommand,
  startDevServer,
} from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import {
  currentNativeSandbox,
  leasedNativeSandbox,
  nativeLeaseToken,
} from "./lease-fixture.js";
import { nativePhase } from "./phase-fixture.js";

describe("native starter D1 snapshot integration", () => {
  it.each([
    { databaseUsed: false, authenticated: false },
    { databaseUsed: true, authenticated: false },
    { databaseUsed: true, authenticated: true },
  ])(
    "manual checkpoint recovers exact saved source and optional D1 after physical retirement (DB=$databaseUsed, App=$authenticated)",
    async ({ databaseUsed, authenticated }) => {
      const id = newUuidV7();
      await leasedNativeSandbox(id);
      const resolve = () => currentNativeSandbox(id);
      const manager = new WorkspaceManager();
      const deadline = new OperationDeadline(180000);
      const source = {
        branch: "vibeeasy/dev",
        databaseEnabled: databaseUsed,
        accountsEnabled: authenticated,
        template: {
          versionId: authenticated
            ? APP_VERSION_ID
            : databaseUsed
              ? STARTER_VERSION_ID
              : SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
          sourceRef: authenticated
            ? APP_SOURCE_REF
            : databaseUsed
              ? STARTER_SOURCE_REF
              : SOURCE_ONLY_ACCEPTANCE_REF,
          bootstrapAllowed: true,
        },
      };
      let sourceKey: string | undefined;
      const sqlKey = `task-312/${id}.sql`;
      const command = async (argv: [string, ...string[]]) => {
        const reply = await runCommand(resolve(), argv, {
          deadline,
          maxOutputBytes: 8192,
          timeoutMs: deadline.remainingMs(90000),
        });
        expectCompletedCommandResult(reply);
        return reply;
      };
      const sql = (query: string) =>
        command([
          "pnpm",
          "exec",
          "wrangler",
          "d1",
          "execute",
          "DB",
          "--local",
          `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
          `--command=${query}`,
        ]);
      try {
        await manager.prepare(resolve(), source, {
          dependencies: true,
          deadline,
        });
        await resolve().writeSource(
          `${PROJECT_DIR}/retained.txt`,
          new TextEncoder().encode("saved source"),
          deadline.deadlineMs,
        );
        if (authenticated) {
          await sql(
            "INSERT INTO user (id,name,email,created_at,updated_at) VALUES ('fixture-user','Fixture','fixture@example.invalid',1,1); INSERT INTO account (id,account_id,provider_id,user_id,password,created_at,updated_at) VALUES ('fixture-account','fixture-user','credential','fixture-user','synthetic-hash',1,1); INSERT INTO session (id,expires_at,token,created_at,updated_at,user_id) VALUES ('fixture-session',9999999999999,'synthetic-token',1,1,'fixture-user'); CREATE TABLE note_audit (text TEXT NOT NULL); CREATE TRIGGER note_written AFTER INSERT ON notes BEGIN INSERT INTO note_audit (text) VALUES (NEW.text); END; INSERT INTO notes (user_id,text) VALUES ('fixture-user','saved row')",
          );
        } else if (databaseUsed)
          await sql("INSERT INTO notes (text) VALUES ('saved row')");
        const warm = await manager.prepareLocalCheckpoint(
          resolve(),
          source,
          "saved",
          deadline,
        );
        expect(warm.databaseUsed).toBe(databaseUsed);
        const captured = await resolve().backupSource(
          newUuidV7(),
          deadline.deadlineMs,
        );
        expect(captured.commit_sha).toBe(warm.commitSha);
        sourceKey = `development-source/v1/${captured.record.id}.tar.zst`;
        const snapshots = new SandboxDevelopmentDbSnapshotRuntime(resolve);
        let snapshot: { sha256: string; sizeBytes: number } | undefined;
        if (databaseUsed) {
          const artifact = await snapshots.exportSql(
            id,
            DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
            deadline,
          );
          try {
            await new R2DevelopmentDbSnapshotStore(
              env.DEVELOPMENT_DB_SNAPSHOTS,
            ).putIfAbsent(
              sqlKey,
              artifact.stream,
              {
                sha256: artifact.sha256,
                sizeBytes: artifact.sizeBytes,
                formatVersion: 1,
              },
              DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
              deadline.remainingMs(60000),
            );
            snapshot = {
              sha256: artifact.sha256,
              sizeBytes: artifact.sizeBytes,
            };
          } finally {
            await artifact.cleanup();
          }
          await sql(
            authenticated
              ? "INSERT INTO notes (user_id,text) VALUES ('fixture-user','discard row')"
              : "INSERT INTO notes (text) VALUES ('discard row')",
          );
        }
        await resolve().writeSource(
          `${PROJECT_DIR}/retained.txt`,
          new TextEncoder().encode("discard source"),
          deadline.deadlineMs,
        );
        await resolve().releaseWork(nativeLeaseToken(id));
        await resolve().destroyCompute({
          purpose: "owned_test_reset",
          correlationId: newUuidV7(),
        });
        const recovered = await manager.prepareLocalCheckpoint(
          resolve(),
          source,
          "recovered",
          deadline,
          async (sha) => {
            expect(sha).toBe(warm.commitSha);
            if (!databaseUsed) return;
            const object = await env.DEVELOPMENT_DB_SNAPSHOTS.get(sqlKey);
            if (!object || !snapshot) throw Error("owned SQL snapshot missing");
            const staged = await snapshots.stageVerifiedSql(
              id,
              object.body,
              snapshot.sizeBytes,
              snapshot.sha256,
              DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
              deadline,
            );
            try {
              await new SandboxDevelopmentDbImporter(resolve).importVerifiedSql(
                id,
                staged.path,
                deadline,
              );
            } finally {
              await staged.cleanup();
            }
          },
          async () => ({
            ...source,
            template: { ...source.template, bootstrapAllowed: false },
            checkpoint: { record: captured.record, commitSha: warm.commitSha },
          }),
        );
        expect(recovered).toEqual({
          commitSha: warm.commitSha,
          databaseUsed,
          wasRunning: false,
        });
        expect(
          (await command(["cat", `${PROJECT_DIR}/retained.txt`])).stdout,
        ).toBe("saved source");
        if (databaseUsed) {
          const rows = await sql("SELECT text FROM notes ORDER BY id");
          expect(rows.stdout).toContain("saved row");
          expect(rows.stdout).not.toContain("discard row");
          if (authenticated) {
            const identity = await sql(
              "SELECT (SELECT count(*) FROM user) AS users, (SELECT count(*) FROM account WHERE user_id='fixture-user' AND password='synthetic-hash') AS accounts, (SELECT count(*) FROM session WHERE user_id='fixture-user' AND token='synthetic-token') AS sessions, (SELECT count(*) FROM note_audit) AS audits",
            );
            expect(identity.stdout).toContain('"users": 1');
            expect(identity.stdout).toContain('"accounts": 1');
            expect(identity.stdout).toContain('"sessions": 1');
            expect(identity.stdout).toContain('"audits": 1');
          }
        }
      } finally {
        if (sourceKey) await env.DEVELOPMENT_SOURCE_BACKUPS.delete(sourceKey);
        await env.DEVELOPMENT_DB_SNAPSHOTS.delete(sqlKey);
        await resolve().destroyCompute({
          purpose: "owned_test_reset",
          correlationId: newUuidV7(),
        });
      }
    },
    180000,
  );

  it("shares Vite/migration state and restores streamed SQL before runtime readiness", async () => {
    const id = newUuidV7();
    const sandbox = await leasedNativeSandbox(id);
    const resolve = () => currentNativeSandbox(id);
    const deadline = new OperationDeadline(180000);
    let cleanupExport: (() => Promise<void>) | undefined;
    let cleanupStage: (() => Promise<void>) | undefined;
    const command = async (argv: [string, ...string[]]) => {
      const reply = await runCommand(resolve(), argv, {
        deadline,
        maxOutputBytes: 8192,
        timeoutMs: deadline.remainingMs(90000),
      });
      expectCompletedCommandResult(reply);
      return reply;
    };
    const sql = (query: string) =>
      command([
        "pnpm",
        "exec",
        "wrangler",
        "d1",
        "execute",
        "DB",
        "--local",
        `--persist-to=${LOCAL_D1_PERSIST_PATH}`,
        `--command=${query}`,
      ]);
    const count = async () => {
      const response = await resolve().fetch(
        new Request("http://localhost:5173/api/database"),
      );
      expect(response.status).toBe(200);
      return response.json();
    };
    try {
      await sandbox.mkdir(PROJECT_DIR);
      for (const [name, content] of Object.entries(
        inject("starterApplication") as Record<string, string>,
      )) {
        await sandbox.writeSource(
          `${PROJECT_DIR}/${name}`,
          new TextEncoder().encode(content),
          deadline.deadlineMs,
        );
      }
      await command([
        "pnpm",
        "install",
        "--offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ]);
      await applyLocalD1Migrations(resolve(), deadline);
      await sql("INSERT INTO notes (text) VALUES ('retained snapshot row')");
      await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
      const beforeExit = await resolve().inspectRole(
        "dev",
        deadline.deadlineMs,
      );
      if (!beforeExit) throw Error("native_dev_role_missing");
      await sandbox.writeSource(
        `${PROJECT_DIR}/unsaved.txt`,
        new TextEncoder().encode("retained unsaved source"),
        deadline.deadlineMs,
      );
      // Exit the canonical application group without role-directory cleanup.
      await command(["kill", "--signal", "TERM", "--", `-${beforeExit.pid}`]);
      await expect
        .poll(
          async () =>
            (await resolve().inspectRole("dev", deadline.deadlineMs))?.state,
        )
        .toBe("exited");
      const replacement = await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(replacement.processId).not.toBe(beforeExit.id);
      expect(
        (await resolve().inspectRole("dev", deadline.deadlineMs))?.generation,
      ).toBe(beforeExit.generation);
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
      expect(
        (await command(["cat", `${PROJECT_DIR}/unsaved.txt`])).stdout,
      ).toBe("retained unsaved source");

      expect(
        await quiesceDevServer(resolve(), deadline.remainingMs(10000)),
      ).toBe(true);
      const snapshots = new SandboxDevelopmentDbSnapshotRuntime(resolve);
      const artifact = await snapshots.exportSql(
        id,
        DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
        deadline,
      );
      cleanupExport = artifact.cleanup;
      await sql("INSERT INTO notes (text) VALUES ('discard after restore')");
      const staged = await snapshots.stageVerifiedSql(
        id,
        artifact.stream,
        artifact.sizeBytes,
        artifact.sha256,
        DEFAULT_QUOTA_POLICY.snapshots.maxSnapshotBytes,
        deadline,
      );
      cleanupStage = staged.cleanup;
      await new SandboxDevelopmentDbImporter(resolve).importVerifiedSql(
        id,
        staged.path,
        deadline,
      );
      await applyLocalD1Migrations(resolve(), deadline);
      await startDevServer(resolve(), {
        timeoutMs: deadline.remainingMs(60000),
      });
      expect(await count()).toMatchObject({ status: "ok", count: 1 });
    } finally {
      await cleanupStage?.();
      await cleanupExport?.();
      await resolve().destroyCompute({
        purpose: "owned_test_reset",
        correlationId: crypto.randomUUID(),
      });
    }
  }, 180000);
});

it("starts Better Auth through the managed Vite/workerd role with exact Working bindings and restarts changed inputs", async () => {
  const id = newUuidV7();
  await leasedNativeSandbox(id);
  const resolve = () => currentNativeSandbox(id);
  const manager = new WorkspaceManager();
  const deadline = new OperationDeadline(180000);
  const source = {
    branch: "vibeeasy/dev",
    databaseEnabled: false,
    accountsEnabled: true,
    template: {
      versionId: SOURCE_ONLY_ACCEPTANCE_VERSION_ID,
      sourceRef: SOURCE_ONLY_ACCEPTANCE_REF,
      bootstrapAllowed: true,
    },
  };
  const config = {
    ...env,
    VIBEEASY_APP_AUTH_ROOT_SECRET: "0123456789abcdef0123456789abcdef",
    PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
    PREVIEW_HOST_PREFIX: "prj-" as const,
  };
  const runtime = new CloudflareWorkspaceRuntime(
    config,
    () => resolve(),
    manager,
  );
  const command = async (argv: [string, ...string[]]) => {
    const result = await runCommand(resolve(), argv, {
      deadline,
      maxOutputBytes: 8192,
    });
    expectCompletedCommandResult(result);
    return result;
  };
  try {
    await nativePhase("auth fixture preparation", () =>
      manager.prepare(resolve(), source, { dependencies: true, deadline }),
    );
    const viteConfig = (await command(["cat", `${PROJECT_DIR}/vite.config.ts`]))
      .stdout;
    const wranglerConfig = (
      await command(["cat", `${PROJECT_DIR}/wrangler.jsonc`])
    ).stdout;
    expect(viteConfig.match(/cloudflare\(\{/g)).toHaveLength(1);
    await resolve().writeSource(
      `${PROJECT_DIR}/vite.config.ts`,
      new TextEncoder().encode(
        'const appOrigin = process.env.VIBEEASY_APP_ORIGIN;\nif (!appOrigin) throw new Error("VIBEEASY_APP_ORIGIN is required");\n' +
          viteConfig.replace(
            "cloudflare({",
            "cloudflare({ config: { vars: { VIBEEASY_APP_ORIGIN: appOrigin, VIBEEASY_INTERNAL_ACCOUNTS: process.env.VIBEEASY_INTERNAL_ACCOUNTS } },",
          ),
      ),
      deadline.deadlineMs,
    );
    await resolve().writeSource(
      `${PROJECT_DIR}/wrangler.jsonc`,
      new TextEncoder().encode(
        JSON.stringify({
          ...JSON.parse(wranglerConfig),
          secrets: { required: ["BETTER_AUTH_SECRET"] },
        }),
      ),
      deadline.deadlineMs,
    );
    await resolve().writeSource(
      `${PROJECT_DIR}/src/server/index.ts`,
      new TextEncoder().encode(inject("workingAuthWorker")),
      deadline.deadlineMs,
    );
    const ready = await nativePhase("initial auth role readiness", () =>
      runtime.ensure(id, source),
    );
    const origin = `https://${buildPreviewHost(formatProjectId(id), config.PREVIEW_BASE_HOST, config.PREVIEW_HOST_PREFIX)}`;
    const inspection = await command([
      "curl",
      "--silent",
      "--fail",
      "http://127.0.0.1:5173/api/inspection",
    ]);
    expect(JSON.parse(inspection.stdout)).toEqual({
      accounts: true,
      origin,
      secretLength: 43,
      processOnlyBindings: [],
    });
    const session = await command([
      "curl",
      "--silent",
      "--fail",
      "http://127.0.0.1:5173/api/auth/get-session",
    ]);
    expect(session.stdout).toBe("null");
    const role = await resolve().inspectRole("dev");
    expect(role?.state).toBe("running");
    const signed = await accountRequest(
      config.VIBEEASY_APP_AUTH_ROOT_SECRET,
      {
        projectId: parseProjectId(formatProjectId(id)),
        target: "working",
        origin,
      },
      "status",
      {},
    );
    const accountStatus = await nativePhase(
      "signed exact-origin native account invocation",
      () =>
        resolve().fetchAccounts(
          signed,
          role?.id ?? "",
          role?.generation ?? "",
          deadline.deadlineMs,
        ),
    );
    const accountResult = await accountStatus.json();
    expect(accountResult).toEqual({ state: "available" });
    expect(accountStatus.status).toBe(200);
    const passive = await env.PROJECT_SANDBOX.getByName(id).fetchAccountStatus(
      await accountRequest(
        config.VIBEEASY_APP_AUTH_ROOT_SECRET,
        {
          projectId: parseProjectId(formatProjectId(id)),
          target: "working",
          origin,
        },
        "status",
        {},
      ),
      role?.id ?? "",
      role?.generation ?? "",
      deadline.deadlineMs,
    );
    expect(passive.status).toBe(200);
    expect(await passive.json()).toEqual({ state: "available" });
    const stale = await resolve().fetchAccounts(
      await accountRequest(
        config.VIBEEASY_APP_AUTH_ROOT_SECRET,
        {
          projectId: parseProjectId(formatProjectId(id)),
          target: "working",
          origin,
        },
        "status",
        {},
      ),
      "stale-role",
      role?.generation ?? "",
      deadline.deadlineMs,
    );
    expect(stale.status).toBe(503);
    await stale.body?.cancel();

    const secret = await deriveGeneratedAppAuthSecret(
      config.VIBEEASY_APP_AUTH_ROOT_SECRET,
      parseProjectId(formatProjectId(id)),
      "working",
    );
    expect(JSON.stringify(ready)).not.toContain(secret);
    const hex = Array.from(new TextEncoder().encode(secret), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const scan = await command([
      "node",
      "-e",
      `const fs=require('fs'),key=Buffer.from('${hex}','hex');let total=0;function scan(dir){for(const f of fs.readdirSync(dir,{withFileTypes:true})){if(['node_modules','.git'].includes(f.name))continue;const path=dir+'/'+f.name;if(f.isDirectory())scan(path);else if(f.isFile()){const size=fs.statSync(path).size;total+=size;if(size>1048576||total>67108864)throw Error('fixture_scan_bound');if(fs.readFileSync(path).includes(key))process.exit(3)}}}scan('/workspace/project');scan('/workspace/.vibeeasy-runtime');if(fs.readFileSync('/workspace/.vibeeasy-prepared.json').includes(key))process.exit(4);`,
    ]);
    expect(scan.exit_code).toBe(0);
    expect(JSON.stringify(await runtime.logs(id))).not.toContain(secret);
    expect(
      (
        await nativePhase("auth warm role reuse", () =>
          runtime.ensure(id, source),
        )
      ).dev_process_id,
    ).toBe(ready.dev_process_id);
    const changed = new CloudflareWorkspaceRuntime(
      {
        ...config,
        VIBEEASY_APP_AUTH_ROOT_SECRET:
          "new-root-0123456789abcdef0123456789abcdef",
      },
      () => resolve(),
      manager,
    );
    const replacement = await nativePhase("auth root change readiness", () =>
      changed.ensure(id, source),
    );
    expect(replacement.dev_process_id).not.toBe(ready.dev_process_id);
    await nativePhase("auth checkpoint quiescence", () =>
      quiesceDevServer(resolve()),
    );
    await nativePhase("auth checkpoint resume readiness", () =>
      changed.resumeAfterCheckpoint(id, true, deadline, source),
    );
    expect(
      (
        await command([
          "curl",
          "--silent",
          "--fail",
          "http://127.0.0.1:5173/api/auth/get-session",
        ])
      ).stdout,
    ).toBe("null");
    // Accounts-disabled source has no required auth bindings. Restore that
    // contract before proving capability removal retires the auth dev role.
    await nativePhase("auth source transition quiescence", () =>
      quiesceDevServer(resolve()),
    );
    for (const [name, content] of [
      ["vite.config.ts", viteConfig],
      ["wrangler.jsonc", wranglerConfig],
    ] as const) {
      await resolve().writeSource(
        `${PROJECT_DIR}/${name}`,
        new TextEncoder().encode(content),
        deadline.deadlineMs,
      );
    }
    await nativePhase("Accounts removal readiness", () =>
      runtime.ensure(id, { ...source, accountsEnabled: false }),
    );
    expect(
      JSON.parse(
        (
          await command([
            "curl",
            "--silent",
            "--fail",
            "http://127.0.0.1:5173/api/inspection",
          ])
        ).stdout,
      ),
    ).toEqual({ accounts: false });
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}, 180000);

it("observes cold account status without creating compute or mutation admission", async () => {
  const id = newUuidV7();
  const stub = env.PROJECT_SANDBOX.getByName(id);
  const request = await accountRequest(
    "0123456789abcdef0123456789abcdef",
    {
      projectId: parseProjectId(formatProjectId(id)),
      target: "working",
      origin: "https://app.test",
    },
    "status",
    {},
  );
  expect(await stub.inspectRole("dev")).toBeNull();
  const response = await stub.fetchAccountStatus(
    request,
    "absent",
    "absent",
    Date.now() + 30_000,
  );
  expect(response.status).toBe(503);
  await response.body?.cancel();
  expect(await stub.inspectRole("dev")).toBeNull();
});
