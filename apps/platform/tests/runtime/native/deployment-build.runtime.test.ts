import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DirectoryBackup } from "@cloudflare/sandbox";
import { DEFAULT_QUOTA_POLICY, PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { formatDeploymentId, newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import {
  artifactFingerprint,
  artifactKey,
  type BuildArtifact,
  buildPayload,
  digest,
} from "../../../src/deployments/build-artifact.js";
import { deploymentBuildRuntime } from "../../../src/deployments/build-composition.js";
import { migrationBundle } from "../../../src/deployments/migration-bundle.js";
import { DeploymentPhaseFailure } from "../../../src/deployments/phase-failure.js";
import {
  type SourceBackupRecord,
  SourceBackupRecordSchema,
} from "../../../src/development-source-backups/record.js";
import {
  getDiagnosticContext,
  projectPrivateError,
} from "../../../src/errors.js";
import { Telemetry } from "../../../src/observability.js";
import {
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
  GAME_SOURCE_REF,
  GAME_VERSION_ID,
  templateSource,
} from "../../../src/projects/templates/registry.js";
import { SOURCE_BACKUP_STORAGE } from "../../../src/sandbox/source-backups.js";
import {
  testDatabaseConfig,
  testDatabaseMigration,
} from "../../support/basic-application.js";

it.each([
  { profile: "vite", databaseRequired: true },
  { profile: "vite", databaseRequired: false },
  { profile: "astro", databaseRequired: false },
  { profile: "game", databaseRequired: false },
  { profile: "compile-failure", databaseRequired: false },
  { profile: "install-failure", databaseRequired: false },
  { profile: "compile-failure", databaseRequired: false, fault: "cleanup" },
  { profile: "compile-failure", databaseRequired: false, fault: "stderr" },
  { profile: "success", databaseRequired: false },
])(
  "restores an exact real backup, builds offline with $profile and DB applicability $databaseRequired fault $fault and recovers after eviction",
  async ({ profile, databaseRequired, fault }) => {
    const id = newUuidV7();
    const runner = env.DEPLOYMENT_BUILD_RUNNER.getByName(id);
    let backup: SourceBackupRecord | undefined;
    const key = `deployment-build/v1/${id}.json`;
    try {
      const files: Record<string, string> =
        profile === "astro"
          ? JSON.parse(
              (env as unknown as { ASTRO_BUILD_FIXTURE: string })
                .ASTRO_BUILD_FIXTURE,
            )
          : {
              ...templateSource(
                profile === "game" ? GAME_VERSION_ID : BASIC_VERSION_ID,
                profile === "game" ? GAME_SOURCE_REF : BASIC_SOURCE_REF,
              ).files,
            };
      if (profile === "astro") {
        const pkg = JSON.parse(files["package.json"] ?? "{}");
        pkg.scripts.preinstall =
          "node -e \"throw Error('fixture_install_hook')\"";
        pkg.scripts.postinstall = pkg.scripts.preinstall;
        files["package.json"] = JSON.stringify(pkg);
      }
      if (databaseRequired && profile === "vite") {
        files["wrangler.jsonc"] = JSON.stringify(testDatabaseConfig);
        files["migrations/0000_notes.sql"] = testDatabaseMigration;
      }
      if (!databaseRequired && profile === "vite") {
        for (const name of Object.keys(files))
          if (name.startsWith("migrations/")) delete files[name];
        const config = JSON.parse(files["wrangler.jsonc"] ?? "{}");
        delete config.d1_databases;
        files["wrangler.jsonc"] = JSON.stringify(config);
      }
      files[".env.production"] =
        "VIBEEASY_PUBLIC_URL=https://customer-override.invalid";
      const configFile =
        profile === "astro" ? "astro.config.mjs" : "vite.config.ts";
      files[configFile] =
        `import { accessSync, existsSync, constants as fsConstants } from "node:fs";
if (process.env.VIBEEASY_PUBLIC_URL !== "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com") throw new Error("fixture_public_url");
if (process.getuid?.() !== 1000) throw new Error("fixture_build_user");
if (existsSync("/workspace/project") || existsSync("/workspace/build/.git")) throw new Error("fixture_source_metadata");
for (const key of ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "PRODUCTION_D1_API_TOKEN", "PRODUCTION_WFP_API_TOKEN", "DATABASE_URL", "SANDBOX_ACCESS_SECRET", "BETTER_AUTH_SECRET", "PREVIEW_URL"]) if (process.env[key]) throw new Error("fixture_build_credentials");
let toolingWritable = true; try { accessSync("/opt/build-tooling/runner.mjs", fsConstants.W_OK); } catch { toolingWritable = false; }
if (toolingWritable) throw new Error("fixture_tooling_mutable");
accessSync("/opt/build-tooling/astro-profile.mjs", fsConstants.R_OK);
let wrapperWritable = true; try { accessSync("/opt/build-tooling/astro-profile.mjs", fsConstants.W_OK); } catch { wrapperWritable = false; }
if (wrapperWritable) throw new Error("fixture_astro_tooling_mutable");
${files[configFile]}`;
      if (profile === "compile-failure")
        files[configFile] = `
process.stdout.write('é'.repeat(10000) + '\\nstdout failure marker\\n');
process.stderr.write('\\u001b[31mCannot resolve module fixture\\u001b[0m\\nBearer synthetic-token\\ncookie=synthetic-cookie\\ntoken=synthetic-secret\\npostgres://user:synthetic-password@host/db\\n');
throw Error('Cannot resolve module fixture');
${files[configFile]}`;
      if (profile === "install-failure") {
        const pkg = JSON.parse(files["package.json"] ?? "{}");
        pkg.dependencies["nonexistent-fixture-module"] = "1.0.0";
        files["package.json"] = JSON.stringify(pkg);
      }
      const capture = await runInDurableObject(
        runner,
        async (_instance, state) => {
          const container = state.container;
          if (!container) throw new Error("Missing fixture compute");
          container.start({
            image: container.images.build,
            instance: "standard-1",
            enableInternet: false,
            env: { ...PROJECT_SANDBOX_POLICY.startupEnv },
          });
          const signal = AbortSignal.timeout(20_000);
          const setup = await container.exec(
            [
              "node",
              "-e",
              `const fs=require('fs'),p=require('path'),cp=require('child_process'); const files=JSON.parse(fs.readFileSync(0,'utf8')); for(const [name,content] of Object.entries(files)){const path=p.join('/workspace/project',name);fs.mkdirSync(p.dirname(path),{recursive:true});fs.writeFileSync(path,content);} const run=(...args)=>cp.execFileSync('git',['-C','/workspace/project',...args],{encoding:'utf8'}); run('init','-b','vibeeasy/dev');run('add','.');run('-c','user.name=Fixture','-c','user.email=f@example.invalid','commit','-m','checkpoint');process.stdout.write(run('rev-parse','HEAD'));`,
            ],
            { signal, stdin: "pipe", stderr: "ignore" },
          );
          if (!setup.stdin) throw new Error("Missing fixture stdin");
          const writer = setup.stdin.getWriter();
          await writer.write(new TextEncoder().encode(JSON.stringify(files)));
          await writer.close();
          const output = await setup.output();
          expect(await setup.exitCode).toBe(0);
          const sha = new TextDecoder()
            .decode(output.stdout)
            .trim()
            .split("\n")
            .at(-1);
          if (!sha) throw new Error("Missing fixture SHA");
          const record = await new DirectoryBackup(
            container,
            state.exports.DirectoryBackupGateway,
            SOURCE_BACKUP_STORAGE,
          ).backup({ dir: "/workspace/project", signal });
          // This physical runtime contains dirty later source. The builder must destroy it.
          const dirty = await container.exec(
            [
              "sh",
              "-c",
              "printf 'uncheckpointed-source' > /workspace/project/src/App.tsx; printf 'FAKE_SECRET=must-not-survive' > /workspace/project/.dev.vars",
            ],
            { signal, stdout: "ignore", stderr: "ignore" },
          );
          expect(await dirty.exitCode).toBe(0);
          return { record, sha };
        },
      );
      backup = SourceBackupRecordSchema.parse(capture.record);
      const identity = {
        deploymentId: id,
        checkpointId: crypto.randomUUID(),
        sourceBackupId: crypto.randomUUID(),
        backupSha256: backup.sha256,
        gitCommitSha: capture.sha,
        publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
      };
      const source = backup;
      if (profile === "success") {
        await runInDurableObject(runner, async (instance) => {
          const logger = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
          try {
            const built = await instance.build(
              identity,
              source,
              Date.now() + 90_000,
              false,
            );
            expect(
              await instance.inspect(identity, Date.now() + 10_000),
            ).toEqual({ status: "ready", artifact: built });
            expect(
              await instance.build(
                identity,
                source,
                Date.now() + 10_000,
                false,
              ),
            ).toEqual(built);
            expect(logger).not.toHaveBeenCalled();
          } finally {
            logger.mockRestore();
          }
        });
        return;
      }
      if (profile.endsWith("-failure")) {
        await runInDurableObject(runner, async (instance, state) => {
          const logger = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});
          const seams = instance as unknown as {
            destroy(deadlineMs: number): Promise<void>;
            readDiagnostic(
              stream: ReadableStream<Uint8Array> | null,
              deadlineMs: number,
            ): Promise<Uint8Array>;
          };
          const destroyOriginal = seams.destroy.bind(seams);
          const readOriginal = seams.readDiagnostic.bind(seams);
          let destroys = 0;
          const destroy = vi
            .spyOn(seams, "destroy")
            .mockImplementation(async (deadlineMs) => {
              if (fault === "cleanup" && ++destroys === 2)
                throw Error(
                  "distinctive cleanup acknowledgement lost token=cleanup-canary",
                );
              return destroyOriginal(deadlineMs);
            });
          const read = vi
            .spyOn(seams, "readDiagnostic")
            .mockImplementation(async (...args) => {
              const result = await readOriginal(...args);
              if (fault === "stderr")
                throw Error(
                  "distinctive diagnostic stream read refused token=stderr-canary",
                );
              return result;
            });
          try {
            const failure = await instance
              .build(identity, source, Date.now() + 90_000, false)
              .catch((error: unknown) => error);
            expect(failure).toMatchObject({
              code: "deployment.failed",
              outcome: fault === "cleanup" ? "unknown" : "never",
            });
            const records = logger.mock.calls.map((call) => call[0]);
            expect(
              records.filter((record) => record.event === "platform.error"),
            ).toHaveLength(1);
            expect(
              records.filter(
                (record) => record.event === "deployment.build_failed",
              ),
            ).toHaveLength(1);
            const event = records.find(
              (record) => record.event === "deployment.build_failed",
            );
            const origin = records.find(
              (record) => record.event === "platform.error",
            );
            const evidence = JSON.stringify(origin);
            expect(evidence).toContain("deployment-build-runner.ts");
            expect(evidence).toContain(
              fault === "stderr"
                ? "build_command_rejected"
                : `build_${profile === "install-failure" ? "install" : "compile"}_rejected`,
            );
            if (fault)
              expect(evidence).toContain(
                fault === "cleanup"
                  ? "distinctive cleanup acknowledgement lost"
                  : "distinctive diagnostic stream read refused",
              );
            expect(evidence).not.toContain("-canary");
            expect(evidence).not.toContain("Cannot resolve module fixture");
            expect(evidence).not.toContain("stdout failure marker");
            expect(origin.deployment_id).toBe(formatDeploymentId(id));
            expect(event.diagnostic_status).toBe(
              fault === "stderr" ? "read_failed" : "available",
            );
            if (fault === "stderr") {
              expect(event.exit_code).toBe(1);
              expect(evidence).toContain('"exit_code":1');
            } else {
              expect(event).toMatchObject({
                event: "deployment.build_failed",
                deployment_id: formatDeploymentId(id),
                stage: profile === "compile-failure" ? "compile" : "install",
                exit_code: 1,
              });
              if (profile === "compile-failure") {
                expect(event.stdout_tail).toContain("stdout failure marker");
                expect(event.stderr_tail).toContain(
                  "Cannot resolve module fixture",
                );
                expect(event.truncated).toBe(true);
              } else
                expect(`${event.stdout_tail}${event.stderr_tail}`).toContain(
                  "ERR_PNPM_",
                );
            }
            const encoded = JSON.stringify(event);
            for (const secret of [
              "synthetic-token",
              "synthetic-cookie",
              "synthetic-secret",
              "synthetic-password",
              "\\u001b",
            ])
              expect(encoded).not.toContain(secret);
            expect(
              new TextEncoder().encode(event.stdout_tail).length,
            ).toBeLessThanOrEqual(8192);
            expect(
              new TextEncoder().encode(event.stderr_tail).length,
            ).toBeLessThanOrEqual(8192);
            expect(state.container?.running).toBe(fault === "cleanup");
            expect(
              (await state.storage.get<{ status: string }>("build"))?.status,
            ).toBe(fault === "cleanup" ? "running" : "settled");
            // The actual DO helper crosses RPC with the returned bounded error;
            // the caller adapter must restore origin/classification without prototypes.
            return failure;
          } finally {
            destroy.mockRestore();
            read.mockRestore();
            logger.mockRestore();
          }
        }).then(async (received) => {
          const terminal: object[] = [];
          const telemetry = new Telemetry(
            {
              service: "platform",
              environment: "local",
              release: "task455",
              trace_id: crypto.randomUUID(),
            },
            {},
            {
              log: () => {},
              warn: (value) => terminal.push(value),
              error: (value) => terminal.push(value),
            },
          );
          const adapter = deploymentBuildRuntime({
            build: async () => {
              throw received;
            },
            inspect: (identity, deadline) => runner.inspect(identity, deadline),
          });
          const caller = await adapter
            .build(identity, source, Date.now() + 10_000, false)
            .catch((error: unknown) => error);
          expect(caller).toBeInstanceOf(DeploymentPhaseFailure);
          expect(getDiagnosticContext(caller)?.origin_error_id).toBe(
            (received as Error & { nativeOrigin: { error_id: string } })
              .nativeOrigin.error_id,
          );
          telemetry.capture(caller);
          telemetry.capture(caller);
          expect(terminal).toHaveLength(1);
          const graph = JSON.stringify(projectPrivateError(caller).evidence);
          expect(graph).toContain(
            fault === "stderr"
              ? "build_command_rejected"
              : `build_${profile === "install-failure" ? "install" : "compile"}_rejected`,
          );
          expect(graph).not.toContain("-canary");
          expect(graph).not.toContain("Cannot resolve module fixture");
          if (fault) {
            const reason =
              fault === "cleanup"
                ? "distinctive cleanup acknowledgement lost"
                : "distinctive diagnostic stream read refused";
            expect(graph).toContain(reason);
            expect(graph).toContain(
              fault === "cleanup" ? "build.cleanup" : "build.stderr",
            );
            expect(JSON.stringify(terminal[0])).toContain(reason);
          }
          expect(JSON.stringify(terminal[0])).toContain(
            getDiagnosticContext(caller)?.origin_error_id,
          );
          expect(JSON.stringify(terminal[0])).not.toContain(
            "Cannot resolve module fixture",
          );
        });
        expect(await env.DEPLOYMENT_ARTIFACTS.head(artifactKey(id))).toBeNull();
        return;
      }
      await runInDurableObject(runner, async (instance) => {
        const seams = instance as unknown as {
          storeArtifact(
            artifact: BuildArtifact,
            payload: Uint8Array,
            deadlineMs: number,
          ): Promise<void>;
        };
        const original = seams.storeArtifact.bind(seams);
        const store = vi
          .spyOn(seams, "storeArtifact")
          .mockImplementation(async (...args) => {
            await original(...args);
            throw new Error("owned lost R2 acknowledgement");
          });
        try {
          const failure = await instance
            .build(identity, source, Date.now() + 90_000, databaseRequired)
            .catch((error: unknown) => error);
          expect(failure).toBeInstanceOf(Error);
          expect(store, String((failure as Error).cause)).toHaveBeenCalledTimes(
            1,
          );
        } finally {
          store.mockRestore();
        }
      });
      const observation = await runner.inspect(identity, Date.now() + 10_000);
      if (observation.status !== "ready")
        throw new Error("Completed upload did not reconcile");
      const artifact = observation.artifact;
      expect(artifact.publicUrl).toBe(identity.publicUrl);
      const object = await env.DEPLOYMENT_ARTIFACTS.get(artifact.objectKey);
      expect(object).not.toBeNull();
      if (!object) throw new Error("Missing fixture artifact");
      const bytes = new Uint8Array(await object.arrayBuffer());
      expect(digest(bytes)).toBe(artifact.payloadSha256);
      const payload = buildPayload(
        JSON.parse(new TextDecoder().decode(bytes)),
        DEFAULT_QUOTA_POLICY.deployments,
      );
      expect(payload.modules.some((file) => file.path === "index.js")).toBe(
        true,
      );
      expect(payload.assets.some((file) => file.path === "index.html")).toBe(
        true,
      );
      if (profile === "astro") {
        const dynamicHtml = atob(
          payload.assets.find(
            (file) => file.path === "blog/checkpoint/index.html",
          )?.bytes ?? "",
        );
        expect(dynamicHtml).toContain("Dynamic checkpoint route checkpoint");
        const html = atob(
          payload.assets.find((file) => file.path === "index.html")?.bytes ??
            "",
        );
        expect(html).toContain(`rel="canonical" href="${identity.publicUrl}"`);
        expect(payload.modules.some((file) => file.path === "entry.mjs")).toBe(
          true,
        );
        expect(
          payload.modules.some((file) =>
            atob(file.bytes).includes("astro-health"),
          ),
        ).toBe(true);
      }
      for (const entry of [...payload.modules, ...payload.assets]) {
        const text = atob(entry.bytes);
        expect(text).not.toContain("must-not-survive");
        expect(text).not.toContain("uncheckpointed-source");
      }
      if (databaseRequired)
        expect(artifact.migrationManifest.length).toBeGreaterThan(0);
      else expect(artifact.migrationManifest).toEqual([]);
      await runInDurableObject(runner, async (_instance, state) =>
        expect(state.container?.running).toBe(false),
      );
      await evictDurableObject(runner);
      expect(await runner.inspect(identity, Date.now() + 10_000)).toEqual({
        status: "ready",
        artifact,
      });
      expect(
        await runner.build(
          identity,
          backup,
          Date.now() + 10_000,
          databaseRequired,
        ),
      ).toEqual(artifact);
      const drift = {
        ...identity,
        publicUrl: "https://different.apps.example.com",
      };
      expect(await runner.inspect(drift, Date.now() + 10_000)).toMatchObject({
        status: "unknown",
        failure: { cause: { cause: { message: "build_identity_drift" } } },
      });
      await expect(
        deploymentBuildRuntime(runner).build(
          drift,
          source,
          Date.now() + 10_000,
          databaseRequired,
        ),
      ).rejects.toMatchObject({ outcome: "never" });
      const runtime = deploymentBuildRuntime(runner);
      const rejected = await runtime
        .build(
          { ...identity, checkpointId: crypto.randomUUID() },
          source,
          Date.now() + 10_000,
        )
        .catch((error: unknown) => error);
      expect(rejected).toMatchObject({
        outcome: "never",
        constructor: DeploymentPhaseFailure,
      });
      expect(getDiagnosticContext(rejected)?.origin_error_id).toMatch(
        /^[0-9a-f-]{36}$/,
      );
      expect(JSON.stringify(projectPrivateError(rejected).evidence)).toContain(
        "build_identity_drift",
      );
      await env.DEPLOYMENT_ARTIFACTS.delete(key);
      expect(await runner.inspect(identity, Date.now() + 10_000)).toEqual({
        status: "unknown",
      });
      await expect(
        runtime.build(identity, source, Date.now() + 10_000, databaseRequired),
      ).rejects.toMatchObject({
        outcome: "unknown",
        constructor: DeploymentPhaseFailure,
      });
      expect(await env.DEPLOYMENT_ARTIFACTS.head(key)).toBeNull();
    } finally {
      await runInDurableObject(runner, async (_instance, state) => {
        await state.container?.destroy();
      });
      await env.DEPLOYMENT_ARTIFACTS.delete(key);
      expect(await env.DEPLOYMENT_ARTIFACTS.head(key)).toBeNull();
      if (backup) {
        const sourceKey = `${SOURCE_BACKUP_STORAGE.prefix}${backup.id}.tar.zst`;
        await env.DEVELOPMENT_SOURCE_BACKUPS.delete(sourceKey);
        expect(await env.DEVELOPMENT_SOURCE_BACKUPS.head(sourceKey)).toBeNull();
      }
    }
  },
);

it.each([
  "before-upload",
  "missing-upload",
  "corrupt-upload",
  "cleanup-failure",
])(
  "inspects %s without repeating build work or releasing uncertain ownership",
  async (kind) => {
    const id = crypto.randomUUID();
    const runner = env.DEPLOYMENT_BUILD_RUNNER.getByName(id);
    const identity = {
      deploymentId: id,
      checkpointId: crypto.randomUUID(),
      sourceBackupId: crypto.randomUUID(),
      backupSha256: "a".repeat(64),
      gitCommitSha: "b".repeat(40),
      publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
    };
    const payload = new TextEncoder().encode(
      JSON.stringify({
        version: 1,
        compatibilityDate: "2026-09-18",
        compatibilityFlags: [],
        modules: [{ path: "index.js", bytes: btoa("export default {};") }],
        assets: [{ path: "index.html", bytes: btoa("fixture") }],
      }),
    );
    const bundle = migrationBundle([]);
    const content = {
      version: 1 as const,
      ...identity,
      payloadSha256: digest(payload),
      sizeBytes: payload.byteLength,
      migrationManifest: bundle.manifest,
      migrationManifestSha256: bundle.sha256,
    };
    const artifact = {
      ...content,
      objectKey: artifactKey(id),
      fingerprint: artifactFingerprint(content),
    };
    try {
      if (kind === "cleanup-failure")
        await env.DEPLOYMENT_ARTIFACTS.put(artifact.objectKey, payload);
      if (kind === "corrupt-upload")
        await env.DEPLOYMENT_ARTIFACTS.put(
          artifact.objectKey,
          new Uint8Array(payload.byteLength),
        );
      await runInDurableObject(runner, async (instance, state) => {
        await state.storage.put("build", {
          identity,
          status: "running",
          ...(kind === "before-upload" ? {} : { artifact }),
        });
        if (kind === "cleanup-failure") {
          const seam = instance as unknown as {
            destroy(deadlineMs: number): Promise<void>;
          };
          const destroy = vi
            .spyOn(seam, "destroy")
            .mockRejectedValue(new Error("owned cleanup response loss"));
          try {
            expect(
              await instance.inspect(identity, Date.now() + 10_000),
            ).toMatchObject({
              status: "unknown",
              failure: {
                outcome: "unknown",
                cause: { message: "owned cleanup response loss" },
              },
            });
            expect(
              (await state.storage.get<{ status: string }>("build"))?.status,
            ).toBe("running");
          } finally {
            destroy.mockRestore();
          }
        }
      });
      await evictDurableObject(runner);
      const result = await runner.inspect(identity, Date.now() + 10_000);
      expect(result.status).toBe(
        kind === "before-upload"
          ? "retry_safe"
          : kind === "cleanup-failure"
            ? "ready"
            : "unknown",
      );
      await runInDurableObject(runner, async (_instance, state) =>
        expect(state.container?.running).toBe(false),
      );
    } finally {
      await env.DEPLOYMENT_ARTIFACTS.delete(artifact.objectKey);
      expect(
        await env.DEPLOYMENT_ARTIFACTS.head(artifact.objectKey),
      ).toBeNull();
      await runInDurableObject(runner, async (_instance, state) => {
        await state.container?.destroy();
      });
    }
  },
);

it.each(["missing", "corrupt"])(
  "rejects %s source backup before acquiring build compute",
  async (kind) => {
    const id = crypto.randomUUID(),
      backupId = crypto.randomUUID();
    const runner = env.DEPLOYMENT_BUILD_RUNNER.getByName(id);
    const sourceKey = `${SOURCE_BACKUP_STORAGE.prefix}${backupId}.tar.zst`;
    const identity = {
      deploymentId: id,
      checkpointId: crypto.randomUUID(),
      sourceBackupId: crypto.randomUUID(),
      backupSha256: "a".repeat(64),
      gitCommitSha: "b".repeat(40),
      publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
    };
    const record = {
      id: backupId,
      dir: "/workspace/project" as const,
      size: 10,
      sha256: identity.backupSha256,
      format: "tar+zstd/1" as const,
    };
    try {
      if (kind === "corrupt")
        await env.DEVELOPMENT_SOURCE_BACKUPS.put(sourceKey, new Uint8Array(10));
      await runInDurableObject(runner, async (instance, state) => {
        await expect(
          instance.build(identity, record, Date.now() + 20_000),
        ).rejects.toMatchObject({ outcome: "never" });
        expect(state.container?.running).toBe(false);
        expect(
          (await state.storage.get<{ status: string }>("build"))?.status,
        ).toBe("settled");
      });
      expect(await env.DEPLOYMENT_ARTIFACTS.head(artifactKey(id))).toBeNull();
    } finally {
      await env.DEVELOPMENT_SOURCE_BACKUPS.delete(sourceKey);
      expect(await env.DEVELOPMENT_SOURCE_BACKUPS.head(sourceKey)).toBeNull();
      await runInDurableObject(runner, async (_instance, state) => {
        await state.container?.destroy();
      });
    }
  },
);

it.each(["error", "null"])(
  "retains %s inspection read rejection at native origin and deployment adapter without settling compute",
  async (kind) => {
    const id = crypto.randomUUID();
    const runner = env.DEPLOYMENT_BUILD_RUNNER.getByName(id);
    const identity = {
      deploymentId: id,
      checkpointId: crypto.randomUUID(),
      sourceBackupId: crypto.randomUUID(),
      backupSha256: "a".repeat(64),
      gitCommitSha: "b".repeat(40),
      publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
    };
    const received = await runInDurableObject(
      runner,
      async (instance, state) => {
        await state.storage.put("build", { identity, status: "running" });
        const read = vi
          .spyOn(state.storage, "get")
          .mockRejectedValue(
            kind === "null"
              ? null
              : new Error(
                  "distinctive build receipt read unavailable token=inspection-canary",
                ),
          );
        const logger = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
          const observation = await instance.inspect(
            identity,
            Date.now() + 10_000,
          );
          expect(observation.status).toBe("unknown");
          const failure =
            observation.status === "unknown" ? observation.failure : undefined;
          expect(failure).toMatchObject({
            outcome: "unknown",
            diagnostic: { phase: "build.inspection" },
          });
          expect(logger).toHaveBeenCalledTimes(1);
          const origin = logger.mock.calls[0]?.[0];
          expect(origin.event).toBe("platform.error");
          expect(JSON.stringify(origin)).toContain(
            kind === "null"
              ? "build inspection threw no exception"
              : "distinctive build receipt read unavailable",
          );
          if (kind === "null")
            expect(JSON.stringify(origin)).toContain("unsupported_message");
          expect(JSON.stringify(origin)).not.toContain("inspection-canary");
          expect(origin.error_id).toBe(
            (failure as Error & { nativeOrigin: { error_id: string } })
              .nativeOrigin.error_id,
          );
          return failure;
        } finally {
          read.mockRestore();
          logger.mockRestore();
          expect(
            (await state.storage.get<{ status: string }>("build"))?.status,
          ).toBe("running");
          expect(state.container?.running).toBe(false);
        }
      },
    );
    const adapter = deploymentBuildRuntime({
      build: (...args) => runner.build(...args),
      inspect: async () => ({ status: "unknown", failure: received as Error }),
    });
    const failure = await adapter
      .inspect(identity, Date.now() + 10_000)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(DeploymentPhaseFailure);
    expect(failure).toMatchObject({ outcome: "unknown" });
    expect(getDiagnosticContext(failure)?.phase).toBe("build.inspection");
    expect(getDiagnosticContext(failure)?.origin_error_id).toBe(
      (received as Error & { nativeOrigin: { error_id: string } }).nativeOrigin
        .error_id,
    );
    expect(JSON.stringify(projectPrivateError(failure).evidence)).toContain(
      kind === "null"
        ? "build inspection threw no exception"
        : "distinctive build receipt read unavailable",
    );
  },
);
