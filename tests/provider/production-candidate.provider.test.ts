import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  formatDeploymentId,
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { build } from "esbuild";
import { expect, inject, it } from "vitest";
import {
  applyMigrations,
  inspectLedger,
} from "../../apps/platform/migration-tooling/runner.mjs";
import {
  DeploymentActivation,
  type ProductionRoutes,
  type RouteObservation,
} from "../../apps/platform/src/deployments/activation.js";
import {
  artifactFingerprint,
  artifactKey,
  digest,
} from "../../apps/platform/src/deployments/build-artifact.js";
import { CloudflareD1 } from "../../apps/platform/src/deployments/cloudflare-d1.js";
import { CloudflareProductionPublisher } from "../../apps/platform/src/deployments/cloudflare-publisher.js";
import { productionHealthPhase } from "../../apps/platform/src/deployments/health.js";
import { liveAppAuthResolver } from "../../apps/platform/src/deployments/live-app-auth.js";
import {
  MIGRATION_LIMITS,
  migrationBundle,
} from "../../apps/platform/src/deployments/migration-bundle.js";
import {
  publicationBytes,
  userWorkerCandidateName,
} from "../../apps/platform/src/deployments/publication.js";
import { DeploymentPublisher } from "../../apps/platform/src/deployments/publisher.js";
import { DeploymentService } from "../../apps/platform/src/deployments/service.js";
import { deriveGeneratedAppAuthSecret } from "../../apps/platform/src/projects/generated-app-auth-secret.js";
import { publicationFixture } from "../../apps/platform/tests/integration/support/publication-fixture.js";
import { d1ProviderTestConfig } from "../cloud/config.js";

// Disposable provider proof uses its own bounded requests; no product-timeout change.
const requestMs = 10_000;
// Task-95's provider path measured 45.36s; two KV transitions now add documented
// cache propagation (60s or more). This proof alone has a 180s outer bound;
// request/health/product clocks stay unchanged and polling observes conditions.
it("publishes exact candidates, healths and cuts over real KV routing after lost responses with no control-plane request dependency", async () => {
  const config = d1ProviderTestConfig();
  const run = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
  const namespace = `e2e-${run}-candidate`;
  const routeTitle = `e2e-${run}-routes`;
  const dispatcher = `e2e-${run}-router`;
  const access = crypto.randomUUID();
  const fixtureTags = ["managed-by-vibeeasy", `fixture-${run}`];
  const directory = await mkdtemp(join(tmpdir(), "vibeeasy-candidate-proof-"));
  const base = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}`;
  const receipts: {
    namespaceId?: string;
    database?: { id: string; name: string };
    attempted: string[];
    candidate?: { scriptName: string; tag: string; etag: string };
    nextCandidate?: { scriptName: string; tag: string; etag: string };
    routeKvId?: string;
    dispatcherTag?: string;
    routeProject?: string;
    nextCandidateDeleted?: boolean;
    optionalCandidates: { scriptName: string; tag: string; etag: string }[];
  } = { attempted: [], optionalCandidates: [] };
  const save = () =>
    writeFile(
      join(directory, "ownership.json"),
      JSON.stringify({
        accountId: config.accountId,
        namespace,
        routeTitle,
        dispatcher,
        ...receipts,
      }),
      { mode: 0o600 },
    );
  const request = async (path: string, method = "GET", body?: BodyInit) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        ...(typeof body === "string"
          ? { "Content-Type": "application/json" }
          : {}),
      },
      ...(body === undefined ? {} : { body }),
      signal: AbortSignal.timeout(requestMs),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Candidate fixture HTTP ${response.status} ${method}`);
    }
    const data = JSON.parse(
      new TextDecoder().decode(
        await publicationBytes(
          response.body,
          256 * 1024,
          AbortSignal.timeout(requestMs),
        ),
      ),
    ) as {
      success: boolean;
      result: Record<string, unknown>;
    };
    if (!data.success) throw new Error("Candidate fixture provider rejection");
    return data.result;
  };
  const absent = async (path: string) => {
    const response = await fetch(`${base}${path}`, {
      headers: { Authorization: `Bearer ${config.apiToken}` },
      signal: AbortSignal.timeout(requestMs),
      redirect: "error",
    });
    if (path.includes("/scripts/") && response.status === 200) {
      const value = JSON.parse(
        new TextDecoder().decode(
          await publicationBytes(
            response.body,
            256 * 1024,
            AbortSignal.timeout(requestMs),
          ),
        ),
      ) as {
        success?: boolean;
        result?: { dispatch_namespace?: string; script?: unknown };
      };
      expect(value.success).toBe(true);
      expect(value.result?.dispatch_namespace).toBe(namespace);
      expect(value.result?.script).toBeNull();
    } else {
      await response.body?.cancel();
      expect(response.status).toBe(404);
    }
  };
  const failures: unknown[] = [];
  let f: Awaited<ReturnType<typeof publicationFixture>> | undefined;
  let noDb: Awaited<ReturnType<typeof publicationFixture>> | undefined;
  let clearRoute: (() => Promise<unknown>) | undefined;
  const d1 = new CloudflareD1(config);
  // Synthetic root is fixture-owned, never a deployed Platform secret.
  const resolveAuth = liveAppAuthResolver(
    "0123456789abcdef0123456789abcdef",
    "apps.fixture.test",
  );
  try {
    await request("/workers/dispatch/namespaces"); // permission preflight before mutation
    await request("/storage/kv/namespaces");
    const subdomain = (await request("/workers/subdomain")).subdomain;
    if (typeof subdomain !== "string" || !/^[a-z0-9-]+$/.test(subdomain))
      throw new Error("PREFLIGHT: workers.dev subdomain required");
    receipts.attempted.push("database");
    await save();
    receipts.database = await d1.create(
      `e2e-${run}-candidate-db`,
      AbortSignal.timeout(requestMs),
    );
    await save();
    f = await publicationFixture(inject("databaseUrl"), config.accountId);
    await f.db
      .update(schema.projects)
      .set({ accountsEnabled: true })
      .where(eq(schema.projects.id, f.projectId));
    await f.db
      .update(schema.productionDatabases)
      .set({ providerId: receipts.database.id })
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    await f.db
      .update(schema.productionMigrationRuns)
      .set({ providerId: receipts.database.id })
      .where(eq(schema.productionMigrationRuns.deploymentId, f.deploymentId));
    const cli = new URL("../../node_modules/cf/bin/cf", import.meta.url)
      .pathname;
    const deadline = Date.now() + 30_000;
    const migrations = await f.migrationRead();
    await applyMigrations(
      cli,
      config,
      receipts.database.id,
      migrations,
      deadline,
    );
    expect(
      await inspectLedger(
        cli,
        config,
        receipts.database.id,
        MIGRATION_LIMITS.count,
        deadline,
      ),
    ).toEqual((await f.run())?.appliedNames);
    receipts.attempted.push("namespace");
    await save();
    const ns = await request(
      "/workers/dispatch/namespaces",
      "POST",
      JSON.stringify({ name: namespace }),
    );
    if (typeof ns.namespace_id !== "string")
      throw new Error("Namespace receipt missing");
    receipts.namespaceId = ns.namespace_id;
    await save();
    noDb = await publicationFixture(
      inject("databaseUrl"),
      config.accountId,
      false,
    );
    const noDbPayload = noDb.payload;
    const noDbPublisher = new DeploymentPublisher(
      noDb.db,
      new CloudflareProductionPublisher({ ...config, namespace }),
      { read: async () => noDbPayload },
      30_000,
      resolveAuth,
    );
    await noDbPublisher.execute(noDb.context);
    const noDbCandidate = await noDb.candidate();
    if (!noDbCandidate?.providerTag || !noDbCandidate.providerEtag)
      throw new Error("Missing DB-less receipt");
    receipts.optionalCandidates.push({
      scriptName: noDbCandidate.scriptName,
      tag: noDbCandidate.providerTag,
      etag: noDbCandidate.providerEtag,
    });
    await save();
    expect(noDbCandidate.databaseId).toBeNull();
    expect(
      await noDb.db
        .select()
        .from(schema.productionDatabases)
        .where(eq(schema.productionDatabases.projectId, noDb.projectId)),
    ).toEqual([]);
    expect(
      (
        await request(
          `/workers/dispatch/namespaces/${namespace}/scripts/${noDbCandidate.scriptName}/settings`,
        )
      ).bindings,
    ).toEqual([{ type: "assets", name: "ASSETS" }]);
    let puts = 0;
    const provider = new CloudflareProductionPublisher(
      { ...config, namespace },
      async (url, init) => {
        const response = await fetch(url, init);
        if (init?.method === "PUT") {
          puts++;
          if (response.ok && puts === 1) {
            await response.body?.cancel();
            throw new Error("synthetic_lost_put_response");
          }
        }
        return response;
      },
    );
    const publisher = new DeploymentPublisher(
      f.db,
      provider,
      {
        read: async () =>
          f?.payload ??
          (() => {
            throw new Error("Missing artifact");
          })(),
      },
      30_000,
      resolveAuth,
    );
    let executeError: unknown;
    try {
      await publisher.execute(f.context);
    } catch (error) {
      executeError = error;
    }
    if (puts !== 1) throw executeError ?? new Error("PUT was not reached");
    expect(executeError).toBeDefined();
    expect(puts).toBe(1);
    const observed = await publisher.reconcile(f.context);
    if (observed !== "succeeded")
      throw new Error(`Candidate inspection ${observed}`);
    expect(await publisher.reconcile(f.context)).toBe("succeeded");
    expect(puts).toBe(1);
    const candidate = await f.candidate();
    if (
      !candidate?.providerTag ||
      !candidate.providerEtag ||
      !candidate.readyAt
    )
      throw new Error("Candidate proof missing");
    receipts.candidate = {
      scriptName: candidate.scriptName,
      tag: candidate.providerTag,
      etag: candidate.providerEtag,
    };
    await save();
    expect(candidate.scriptName).toBe(
      userWorkerCandidateName(f.projectId, f.deploymentId),
    );
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBeNull();
    // The fixture bridge runs the actual KV adapter, health adapter and dispatch Worker.
    const nextId = newUuidV7(),
      nextCheckpoint = newUuidV7();
    const [checkpoint] = await f.db
      .select()
      .from(schema.developmentCheckpoints)
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    const migration = await f.run();
    if (!checkpoint || !migration)
      throw new Error("Missing exact release fixture");
    await f.db.insert(schema.developmentCheckpoints).values({
      ...checkpoint,
      id: nextCheckpoint,
      snapshotId: null,
      sequence: checkpoint.sequence + 1,
    });
    await f.db.insert(schema.deployments).values({
      id: nextId,
      projectId: f.projectId,
      sourceCheckpointId: nextCheckpoint,
    });
    const nextPayload = {
      ...f.payload,
      modules: f.payload.modules.map((module) =>
        module.path === "chunk.js"
          ? {
              ...module,
              bytes: Buffer.from('export const marker="candidate-B";').toString(
                "base64",
              ),
            }
          : module,
      ),
    };
    const nextBytes = Buffer.from(JSON.stringify(nextPayload));
    const nextContent = {
      version: 1 as const,
      deploymentId: nextId,
      checkpointId: nextCheckpoint,
      sourceBackupId: f.sourceBackupId,
      backupSha256: f.artifact.backupSha256,
      gitCommitSha: f.artifact.gitCommitSha,
      publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
      payloadSha256: digest(nextBytes),
      sizeBytes: nextBytes.length,
      migrationManifest: [],
      migrationManifestSha256: migrationBundle([]).sha256,
    };
    const nextArtifact = {
      ...nextContent,
      objectKey: artifactKey(nextId),
      fingerprint: artifactFingerprint(nextContent),
    };
    await f.db.insert(schema.deploymentBuildArtifacts).values({
      deploymentId: nextId,
      projectId: f.projectId,
      checkpointId: nextCheckpoint,
      sourceBackupId: f.sourceBackupId,
      fingerprint: nextArtifact.fingerprint,
      objectKey: nextArtifact.objectKey,
      sizeBytes: nextArtifact.sizeBytes,
      descriptor: nextArtifact,
    });
    await f.db.insert(schema.deploymentSteps).values(
      ["build", "database", "migrate"].map((key) => ({
        deploymentId: nextId,
        key: key as "build" | "database" | "migrate",
        status: key === "build" ? ("succeeded" as const) : ("skipped" as const),
      })),
    );
    const reuseId = newUuidV7(),
      reuseCheckpoint = newUuidV7();
    await f.db.insert(schema.developmentCheckpoints).values({
      ...checkpoint,
      id: reuseCheckpoint,
      sequence: checkpoint.sequence + 2,
    });
    await f.db.insert(schema.deployments).values({
      id: reuseId,
      projectId: f.projectId,
      sourceCheckpointId: reuseCheckpoint,
    });
    await f.db.insert(schema.productionMigrationRuns).values({
      ...migration,
      deploymentId: reuseId,
      checkpointId: reuseCheckpoint,
    });
    const {
      fingerprint: _fingerprint,
      objectKey: _objectKey,
      ...originalContent
    } = f.artifact;
    const reuseContent = {
      ...originalContent,
      deploymentId: reuseId,
      checkpointId: reuseCheckpoint,
    };
    const reuseArtifact = {
      ...reuseContent,
      fingerprint: artifactFingerprint(reuseContent),
      objectKey: artifactKey(reuseId),
    };
    await f.db.insert(schema.deploymentBuildArtifacts).values({
      deploymentId: reuseId,
      projectId: f.projectId,
      checkpointId: reuseCheckpoint,
      sourceBackupId: f.sourceBackupId,
      fingerprint: reuseArtifact.fingerprint,
      objectKey: reuseArtifact.objectKey,
      sizeBytes: reuseArtifact.sizeBytes,
      descriptor: reuseArtifact,
    });
    await f.db.insert(schema.deploymentSteps).values(
      ["build", "database", "migrate"].map((key) => ({
        deploymentId: reuseId,
        key: key as "build" | "database" | "migrate",
        status: "succeeded" as const,
      })),
    );
    await request("/storage/kv/namespaces"); // permission before creation
    receipts.attempted.push("route-kv");
    await save();
    const routeKV = await request(
      "/storage/kv/namespaces",
      "POST",
      JSON.stringify({ title: routeTitle }),
    );
    if (typeof routeKV.id !== "string")
      throw new Error("Missing KV ownership receipt");
    receipts.routeKvId = routeKV.id;
    await save();
    const bundle = await build({
      entryPoints: [
        new URL("./support/production-routing-worker.ts", import.meta.url)
          .pathname,
      ],
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      external: ["node:*", "cloudflare:*"],
    });
    const code = bundle.outputFiles[0]?.text;
    if (!code) throw new Error("Missing fixture router bundle");
    const form = new FormData();
    form.set(
      "metadata",
      new Blob(
        [
          JSON.stringify({
            main_module: "worker.js",
            compatibility_date: "2026-10-01",
            compatibility_flags: ["nodejs_compat"],
            tags: fixtureTags,
            bindings: [
              {
                type: "kv_namespace",
                name: "PRODUCTION_ROUTES",
                namespace_id: receipts.routeKvId,
              },
              { type: "dispatch_namespace", name: "DISPATCHER", namespace },
              { type: "plain_text", name: "ACCESS", text: access },
              {
                type: "plain_text",
                name: "FIXTURE_PROJECT",
                text: formatProjectId(f.projectId),
              },
              {
                type: "plain_text",
                name: "FIXTURE_CANDIDATES",
                text: [
                  candidate.scriptName,
                  noDbCandidate.scriptName,
                  userWorkerCandidateName(f.projectId, reuseId),
                  userWorkerCandidateName(f.projectId, nextId),
                ].join(","),
              },
            ],
            keep_bindings: [],
          }),
        ],
        { type: "application/json" },
      ),
    );
    form.set(
      "worker.js",
      new Blob([code], { type: "application/javascript+module" }),
      "worker.js",
    );
    receipts.attempted.push("dispatcher");
    await save();
    const uploaded = await request(
      `/workers/scripts/${dispatcher}`,
      "PUT",
      form,
    );
    if (typeof uploaded.tag !== "string")
      throw new Error("Missing dispatcher receipt");
    receipts.dispatcherTag = uploaded.tag;
    await save();
    await request(
      `/workers/scripts/${dispatcher}/subdomain`,
      "POST",
      JSON.stringify({ enabled: true }),
    );
    const invoke = async (path: string, body?: unknown) => {
      const response = await fetch(
        `https://${dispatcher}.${subdomain}.workers.dev${path}`,
        {
          method: body === undefined ? "GET" : "POST",
          headers: {
            "x-fixture-access": access,
            ...(body === undefined
              ? {}
              : { "Content-Type": "application/json" }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(requestMs),
          redirect: "error",
        },
      );
      if (!response.ok) {
        const reader = response.body?.getReader();
        const prefix = (await reader?.read())?.value?.subarray(0, 2048);
        await reader?.cancel();
        reader?.releaseLock();
        await writeFile(
          join(directory, "routing-failure.json"),
          JSON.stringify({
            phase: path.split("/")[1],
            status: response.status,
            contentType: response.headers.get("content-type"),
            body: new TextDecoder().decode(prefix),
          }),
          { mode: 0o600 },
        );
        throw new Error(
          `Routing fixture ${path.split("/")[1]} HTTP ${response.status}`,
        );
      }
      const bytes =
        response.status === 204 && response.body === null
          ? new Uint8Array()
          : await publicationBytes(
              response.body,
              4096,
              AbortSignal.timeout(requestMs),
            );
      return new TextDecoder().decode(bytes);
    };
    await expect
      .poll(
        async () => {
          try {
            return await invoke("/ready");
          } catch {
            return "unavailable";
          }
        },
        { timeout: requestMs },
      )
      .toBe(access);
    // workers.dev initialization can return Cloudflare's Page not found HTML
    // independently for later requests after /ready. Observe each actual read path.
    const directCandidate = async (script: string) => {
      await expect
        .poll(() => invoke(`/candidate/${script}`).catch(() => "unavailable"), {
          timeout: requestMs,
        })
        .toBe("owned-fixture");
      await expect
        .poll(
          () =>
            invoke(`/health/${script}`)
              .then(() => true)
              .catch(() => false),
          { timeout: requestMs },
        )
        .toBe(true);
    };
    await directCandidate(noDbCandidate.scriptName);
    let routePuts = 0,
      loseNext = false;
    const routes: ProductionRoutes = {
      inspect: async () =>
        JSON.parse(await invoke("/head")) as RouteObservation | null,
      replace: async (route) => {
        routePuts++;
        await invoke("/put", { route });
        if (loseNext) {
          loseNext = false;
          throw new Error("synthetic_lost_route_response");
        }
      },
    };
    clearRoute = () => invoke("/clear", {});
    receipts.routeProject = formatProjectId(f.projectId);
    await save();
    const originalPayload = f.payload;
    const publication = new DeploymentPublisher(
      f.db,
      new CloudflareProductionPublisher({ ...config, namespace }),
      {
        read: async (artifact) =>
          artifact.deploymentId === nextId ? nextPayload : originalPayload,
      },
      30_000,
      resolveAuth,
    );
    const health = productionHealthPhase(
      publication,
      {
        verify: async (script) => {
          await invoke(`/health/${script}`);
        },
      },
      DEFAULT_RUNTIME_CONFIG.deployments,
    );
    const activation = new DeploymentActivation(
      f.db,
      publication,
      routes,
      30_000,
    );
    const service = new DeploymentService(f.db, {
      publish: publication,
      health,
      activate: activation,
    });
    expect(await service.runPhase(f.deploymentId, "publish")).toBe("succeeded");
    expect(await service.runPhase(f.deploymentId, "health")).toBe("succeeded");
    await expect(invoke("/serve")).rejects.toThrow("HTTP 404"); // Cached negative first route.
    expect(await service.runPhase(f.deploymentId, "activate")).toBe(
      "succeeded",
    );
    await expect
      .poll(() => invoke("/serve").catch(() => "unavailable"), {
        timeout: 90_000,
      })
      .toBe("owned-fixture");
    const first = await routes.inspect(
      receipts.routeProject,
      new AbortController().signal,
    );
    expect(first?.route.deployment).toBe(formatDeploymentId(f.deploymentId));
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: nextId })
      .where(eq(schema.projects.id, f.projectId));
    expect(await service.runPhase(nextId, "publish")).toBe("succeeded");
    const [nextCandidate] = await f.db
      .select()
      .from(schema.deploymentCandidates)
      .where(eq(schema.deploymentCandidates.deploymentId, nextId));
    if (!nextCandidate?.providerTag || !nextCandidate.providerEtag)
      throw new Error("Missing B receipt");
    receipts.nextCandidate = {
      scriptName: nextCandidate.scriptName,
      tag: nextCandidate.providerTag,
      etag: nextCandidate.providerEtag,
    };
    await save();
    expect(await invoke("/serve")).toBe("owned-fixture");
    expect(await service.runPhase(nextId, "health")).toBe("succeeded");
    expect(await invoke("/serve")).toBe("owned-fixture");
    loseNext = true;
    expect(await service.runPhase(nextId, "activate")).toBe("reconciling");
    await expect
      .poll(() => invoke("/serve").catch(() => "unavailable"), {
        timeout: 90_000,
      })
      .toBe("candidate-B");
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBe(f.deploymentId);
    expect(await service.runPhase(nextId, "activate")).toBe("succeeded");
    expect(
      (
        await f.db
          .select()
          .from(schema.projects)
          .where(eq(schema.projects.id, f.projectId))
      )[0]?.activeDeploymentId,
    ).toBe(nextId);
    expect(routePuts).toBe(2);
    const second = await routes.inspect(
      receipts.routeProject,
      new AbortController().signal,
    );
    expect(second?.route.generation).toBe("2");
    expect(await invoke("/serve")).toBe("candidate-B");
    expect(nextCandidate.databaseId).toBeNull();
    expect(
      (await d1.get(receipts.database.id, AbortSignal.timeout(requestMs)))?.id,
    ).toBe(receipts.database.id);
    const [retained] = await f.db
      .select()
      .from(schema.productionDatabases)
      .where(eq(schema.productionDatabases.projectId, f.projectId));
    expect(retained?.providerId).toBe(receipts.database.id);
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: reuseId })
      .where(eq(schema.projects.id, f.projectId));
    await publication.execute({
      projectId: f.projectId,
      deploymentId: reuseId,
      checkpointId: reuseCheckpoint,
    });
    const [reused] = await f.db
      .select()
      .from(schema.deploymentCandidates)
      .where(eq(schema.deploymentCandidates.deploymentId, reuseId));
    if (!reused?.providerTag || !reused.providerEtag)
      throw new Error("Missing reuse receipt");
    receipts.optionalCandidates.push({
      scriptName: reused.scriptName,
      tag: reused.providerTag,
      etag: reused.providerEtag,
    });
    await save();
    expect(reused.databaseId).toBe(receipts.database.id);
    await directCandidate(reused.scriptName);
    const auth = await resolveAuth(f.projectId);
    const working = await deriveGeneratedAppAuthSecret(
      "0123456789abcdef0123456789abcdef",
      parseProjectId(formatProjectId(f.projectId)),
      "working",
    );
    expect(auth.secret === working).toBe(false);
    for (const script of [
      candidate.scriptName,
      nextCandidate.scriptName,
      reused.scriptName,
    ]) {
      const settings = await request(
        `/workers/dispatch/namespaces/${namespace}/scripts/${script}/settings`,
      );
      const bindings = settings.bindings as {
        name: string;
        type: string;
        text?: string;
      }[];
      expect(
        bindings
          .filter((b) => b.name === "BETTER_AUTH_SECRET")
          .map((b) => ({ name: b.name, type: b.type })),
      ).toEqual([{ name: "BETTER_AUTH_SECRET", type: "secret_text" }]);
      // Verify non-readable presence without reading/printing any provider secret value.
      expect(
        bindings
          .filter((b) => b.name === "BETTER_AUTH_SECRET")
          .every((b) => !Object.hasOwn(b, "text")),
      ).toBe(true);
      expect(
        bindings.find((b) => b.name === "VIBEEASY_APP_ORIGIN")?.text ===
          auth.origin,
      ).toBe(true);
    }
    const firstAuth = JSON.parse(await invoke(`/auth/${candidate.scriptName}`));
    const replacementAuth = JSON.parse(
      await invoke(`/auth/${reused.scriptName}`),
    );
    expect(firstAuth).toEqual(replacementAuth);
    expect(firstAuth.origin).toBe(auth.origin);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(auth.secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const signature = Buffer.from(
      await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode("synthetic-session"),
      ),
    ).toString("hex");
    expect(firstAuth.signature === signature).toBe(true);
    // Delete only the receipt-owned B; API absence verifies cleanup, not immediate serving absence.
    const nextPath = `/workers/dispatch/namespaces/${namespace}/scripts/${nextCandidate.scriptName}`;
    const nextDetail = (await request(nextPath)) as {
      script?: { tag?: string; etag?: string };
    };
    expect(nextDetail.script?.tag).toBe(nextCandidate.providerTag);
    expect(nextDetail.script?.etag).toBe(nextCandidate.providerEtag);
    await request(nextPath, "DELETE");
    await absent(nextPath);
    receipts.nextCandidateDeleted = true;
    await save();
  } catch (error) {
    failures.push(error);
  } finally {
    const clean = async (action: () => Promise<void>) => {
      try {
        await action();
      } catch (error) {
        failures.push(error);
      }
    };
    if (receipts.routeProject)
      await clean(async () => {
        if (!clearRoute) throw new Error("Route cleanup capability missing");
        await clearRoute();
      });
    if (receipts.dispatcherTag)
      await clean(async () => {
        const value = await request(`/workers/scripts/${dispatcher}/settings`);
        const settings = (value.settings ?? value) as { tags?: string[] };
        expect(settings?.tags).toEqual(expect.arrayContaining(fixtureTags));
        await request(`/workers/scripts/${dispatcher}`, "DELETE");
        await absent(`/workers/scripts/${dispatcher}/settings`);
      });
    if (receipts.routeKvId)
      await clean(async () => {
        const path = `/storage/kv/namespaces/${receipts.routeKvId}`;
        const namespaces = (await request(
          "/storage/kv/namespaces",
        )) as unknown as { id: string; title: string }[];
        expect(
          namespaces.find((value) => value.id === receipts.routeKvId)?.title,
        ).toBe(routeTitle);
        const keys = (await request(`${path}/keys`)) as unknown as {
          name: string;
        }[];
        expect(
          keys.every((key) => key.name === `projects/${receipts.routeProject}`),
        ).toBe(true);
        if (receipts.routeProject) {
          await request(
            `${path}/values/projects%2F${receipts.routeProject}`,
            "DELETE",
          );
          await expect
            .poll(
              async () =>
                ((await request(`${path}/keys`)) as unknown as unknown[])
                  .length,
              { timeout: 90_000 },
            )
            .toBe(0);
        }
        await request(path, "DELETE");
        await absent(path);
      });
    if (receipts.namespaceId)
      await clean(async () => {
        expect(
          (await request(`/workers/dispatch/namespaces/${namespace}`))
            .namespace_id,
        ).toBe(receipts.namespaceId);
        for (const candidate of [
          receipts.candidate,
          receipts.nextCandidate,
          ...receipts.optionalCandidates,
        ]) {
          if (!candidate) continue;
          if (
            receipts.nextCandidateDeleted &&
            candidate === receipts.nextCandidate
          ) {
            await absent(
              `/workers/dispatch/namespaces/${namespace}/scripts/${candidate.scriptName}`,
            );
            continue;
          }
          const path = `/workers/dispatch/namespaces/${namespace}/scripts/${candidate.scriptName}`;
          const detail = (await request(path)) as {
            script?: { tag?: string; etag?: string };
          };
          expect(detail.script?.tag).toBe(candidate.tag);
          expect(detail.script?.etag).toBe(candidate.etag);
          await request(path, "DELETE");
          await absent(path);
        }
        await request(`/workers/dispatch/namespaces/${namespace}`, "DELETE");
        await absent(`/workers/dispatch/namespaces/${namespace}`);
      });
    if (receipts.database)
      await clean(async () => {
        const database = receipts.database;
        if (!database) throw new Error("Missing database receipt");
        expect(
          (await d1.get(database.id, AbortSignal.timeout(requestMs)))?.name,
        ).toBe(database.name);
        await request(`/d1/database/${database.id}`, "DELETE");
        expect(
          await d1.get(database.id, AbortSignal.timeout(requestMs)),
        ).toBeNull();
      });
    if (
      (receipts.attempted.includes("database") && !receipts.database) ||
      (receipts.attempted.includes("namespace") && !receipts.namespaceId) ||
      (receipts.attempted.includes("route-kv") && !receipts.routeKvId) ||
      (receipts.attempted.includes("dispatcher") && !receipts.dispatcherTag)
    )
      failures.push(
        new Error("Unresolved creation; ownership receipt retained"),
      );
    await clean(async () => {
      await noDb?.cleanup();
      await f?.cleanup();
    });
    if (!failures.length) await rm(directory, { recursive: true });
  }
  if (failures.length)
    throw new AggregateError(
      failures,
      `Candidate proof failed; private receipt: ${directory}`,
    );
}, 180_000);
