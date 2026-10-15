import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, productionApplicationUrl } from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { and, eq } from "drizzle-orm";
import { afterEach, expect, inject, it, vi } from "vitest";
import {
  artifactFingerprint,
  artifactKey,
  type BuildArtifact,
  type BuildProvenance,
  digest,
} from "../../src/deployments/build-artifact.js";
import { deploymentBuildRuntime } from "../../src/deployments/build-composition.js";
import { DeploymentBuilder } from "../../src/deployments/builder.js";
import { migrationBundle } from "../../src/deployments/migration-bundle.js";
import { DeploymentService } from "../../src/deployments/service.js";
import { enrichError } from "../../src/errors.js";
import { Telemetry } from "../../src/observability.js";
import { fixture as createFixture } from "./support/production-migration-fixture.js";

const fixtures: Awaited<ReturnType<typeof createFixture>>[] = [];
afterEach(async () => {
  for (const f of fixtures.splice(0)) await f.cleanup();
});
async function fixture(databaseRequired = true) {
  const f = await createFixture(inject("databaseUrl"), { databaseRequired });
  fixtures.push(f);
  await f.db
    .update(schema.developmentCheckpoints)
    .set({ reason: "manual" })
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  await f.db
    .update(schema.projects)
    .set({ desiredDeploymentId: f.deploymentId })
    .where(eq(schema.projects.id, f.projectId));
  let artifact: BuildArtifact | undefined;
  const build = vi.fn(async (identity: BuildProvenance) => {
    const bundle = migrationBundle(
      databaseRequired
        ? [{ name: "0001_notes.sql", sql: "CREATE TABLE notes(id);" }]
        : [],
    );
    const content = {
      version: 1 as const,
      ...identity,
      payloadSha256: digest("bytes"),
      sizeBytes: 5,
      migrationManifest: bundle.manifest,
      migrationManifestSha256: bundle.sha256,
    };
    artifact = {
      ...content,
      objectKey: artifactKey(identity.deploymentId),
      fingerprint: artifactFingerprint(content),
    };
    return artifact;
  });
  const inspect = vi.fn(async () =>
    artifact
      ? { status: "ready" as const, artifact }
      : { status: "retry_safe" as const },
  );
  let appsDomain = "apps.example.com";
  const builder = new DeploymentBuilder(
    f.db,
    { build, inspect },
    DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
    (projectId) =>
      productionApplicationUrl(formatProjectId(projectId), appsDomain),
  );
  const service = new DeploymentService(f.db, { build: builder });
  return {
    ...f,
    build,
    inspect,
    builder,
    service,
    changeDomain: () => {
      appsDomain = "apps.changed.example.com";
    },
  };
}
it("builds only the deployment checkpoint and persists immutable PostgreSQL provenance", async () => {
  const f = await fixture();
  await f.db
    .update(schema.projects)
    .set({ accountsEnabled: true })
    .where(eq(schema.projects.id, f.projectId));
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
  expect(JSON.stringify(f.build.mock.calls)).not.toMatch(
    /BETTER_AUTH_SECRET|VIBEEASY_APP_ORIGIN|auth|secret/,
  );
  expect(f.build.mock.calls[0]?.[0]).toMatchObject({
    checkpointId: f.checkpointId,
    sourceBackupId: f.sourceBackupId,
    gitCommitSha: "a".repeat(40),
    backupSha256: "b".repeat(64),
    publicUrl: productionApplicationUrl(
      formatProjectId(f.projectId),
      "apps.example.com",
    ),
  });
  const [artifact] = await f.db
    .select()
    .from(schema.deploymentBuildArtifacts)
    .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId));
  expect(artifact?.checkpointId).toBe(f.checkpointId);
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
  expect(f.build).toHaveBeenCalledTimes(1);
});
it("supersession before build avoids compute", async () => {
  const f = await fixture();
  await f.db
    .update(schema.projects)
    .set({ desiredDeploymentId: null })
    .where(eq(schema.projects.id, f.projectId));
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("stopped");
  expect(f.build).not.toHaveBeenCalled();
});
it("supersession during build preserves ownership and stops the next phase", async () => {
  const f = await fixture();
  const original = f.build.getMockImplementation();
  if (!original) throw new Error("Missing build fixture");
  f.build.mockImplementation(async (identity) => {
    const artifact = await original(identity);
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: null })
      .where(eq(schema.projects.id, f.projectId));
    return artifact;
  });
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("stopped");
  expect(await f.service.runPhase(f.deploymentId, "database")).toBe("stopped");
  const rows = await f.db
    .select()
    .from(schema.deploymentBuildArtifacts)
    .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId));
  expect(rows).toHaveLength(1);
});
it("lost build response reconciles exact completed artifact without executing again", async () => {
  const f = await fixture();
  const original = f.build.getMockImplementation();
  if (!original) throw new Error("Missing build fixture");
  f.build.mockImplementation(async (identity) => {
    await original(identity);
    throw new Error("lost response");
  });
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("reconciling");
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
  expect(f.build).toHaveBeenCalledTimes(1);
});
it("rejects an artifact belonging to another checkpoint", async () => {
  const f = await fixture();
  const original = f.build.getMockImplementation();
  if (!original) throw new Error("Missing build fixture");
  f.build.mockImplementation(async (identity) => ({
    ...(await original(identity)),
    checkpointId: crypto.randomUUID(),
  }));
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("failed");
  expect(
    await f.db
      .select()
      .from(schema.deploymentBuildArtifacts)
      .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId)),
  ).toHaveLength(0);
});

it("later current checkpoints cannot change an earlier deployment's build source", async () => {
  const f = await fixture();
  const [old] = await f.db
    .select()
    .from(schema.developmentCheckpoints)
    .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
  if (!old) throw new Error("Missing checkpoint fixture");
  const backupId = crypto.randomUUID(),
    checkpointId = crypto.randomUUID();
  await f.db.insert(schema.developmentSourceBackups).values({
    id: backupId,
    projectId: f.projectId,
    providerBackupId: crypto.randomUUID(),
    dir: "/workspace/project",
    sizeBytes: 101,
    sha256: "d".repeat(64),
    format: "tar+zstd/1",
    gitCommitSha: "e".repeat(40),
  });
  await f.db.insert(schema.developmentCheckpoints).values({
    ...old,
    id: checkpointId,
    sourceBackupId: backupId,
    sequence: 2,
  });
  await f.db
    .update(schema.projects)
    .set({ currentDevelopmentCheckpointId: checkpointId })
    .where(eq(schema.projects.id, f.projectId));
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
  expect(f.build.mock.calls[0]?.[0]).toMatchObject({
    checkpointId: f.checkpointId,
    sourceBackupId: f.sourceBackupId,
    backupSha256: "b".repeat(64),
  });
});

it("source-only build receives exact checkpoint applicability with canonical empty provenance", async () => {
  const f = await fixture(false);
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("succeeded");
  expect(f.build).toHaveBeenCalledWith(
    expect.objectContaining({ checkpointId: f.checkpointId }),
    expect.any(Object),
    expect.any(Number),
    false,
  );
  const [row] = await f.db
    .select()
    .from(schema.deploymentBuildArtifacts)
    .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId));
  expect(row?.descriptor).toMatchObject({
    migrationManifest: [],
    migrationManifestSha256: migrationBundle([]).sha256,
  });
  expect(
    await f.builder.reconcile({
      deploymentId: f.deploymentId,
      projectId: f.projectId,
      checkpointId: f.checkpointId,
    }),
  ).toBe("succeeded");
});

it("lost-response reconciliation rejects public-origin drift without accepting or rebuilding bytes", async () => {
  const f = await fixture(false);
  const original = f.build.getMockImplementation();
  if (!original) throw new Error("Missing fixture builder");
  f.build.mockImplementation(async (identity) => {
    await original(identity);
    throw new Error("lost response");
  });
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("reconciling");
  f.changeDomain();
  await expect(
    f.builder.reconcile({
      deploymentId: f.deploymentId,
      projectId: f.projectId,
      checkpointId: f.checkpointId,
    }),
  ).rejects.toMatchObject({
    outcome: "never",
    cause: new Error("build_provenance_drift"),
  });
  expect(f.build).toHaveBeenCalledTimes(1);
  expect(
    await f.db
      .select()
      .from(schema.deploymentBuildArtifacts)
      .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId)),
  ).toHaveLength(0);
});

it("captures a failed build inspection once and keeps PostgreSQL reconciling without replay", async () => {
  const f = await fixture(false);
  f.build.mockRejectedValueOnce(new Error("owned build response lost"));
  expect(await f.service.runPhase(f.deploymentId, "build")).toBe("reconciling");
  const originId = crypto.randomUUID();
  // Narrow native port fixture; real native origin/RPC proof lives in the native lane.
  const failure = Object.assign(
    new Error("The deployment could not be completed.", {
      cause: new Error(
        "distinctive receipt storage unavailable token=integration-canary",
      ),
    }),
    {
      name: "VibeEasyError",
      code: "deployment.failed",
      outcome: "unknown",
      nativeOrigin: { status: "emitted", error_id: originId },
      diagnostic: { phase: "build.inspection" },
    },
  );
  const runtime = deploymentBuildRuntime({
    build: f.build,
    inspect: async () => ({ status: "unknown", failure }),
  });
  const builder = new DeploymentBuilder(
    f.db,
    runtime,
    DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
    () => "https://fixture.invalid",
  );
  const records: object[] = [];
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
      warn: (value) => records.push(value),
      error: (value) => records.push(value),
    },
  );
  const service = new DeploymentService(
    f.db,
    { build: builder },
    undefined,
    undefined,
    (error, context) => {
      telemetry.capture(enrichError(error, context));
    },
  );
  expect(await service.runPhase(f.deploymentId, "build")).toBe("reconciling");
  expect(f.build).toHaveBeenCalledTimes(1);
  expect(records).toHaveLength(1);
  const encoded = JSON.stringify(records[0]);
  expect(encoded).toContain("distinctive receipt storage unavailable");
  expect(encoded).toContain(originId);
  expect(encoded).toContain("build.inspect");
  expect(encoded).not.toContain("integration-canary");
  const [row] = await f.db
    .select()
    .from(schema.deploymentSteps)
    .where(
      and(
        eq(schema.deploymentSteps.deploymentId, f.deploymentId),
        eq(schema.deploymentSteps.key, "build"),
      ),
    );
  expect(row).toMatchObject({
    key: "build",
    status: "reconciling",
    retrySafe: false,
  });
  expect(
    await f.db
      .select()
      .from(schema.deploymentBuildArtifacts)
      .where(eq(schema.deploymentBuildArtifacts.deploymentId, f.deploymentId)),
  ).toHaveLength(0);
});
