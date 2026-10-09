import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { vi } from "vitest";
import {
  artifactFingerprint,
  artifactKey,
  buildPayload,
  digest,
} from "../../../src/deployments/build-artifact.js";
import { migrationBundle } from "../../../src/deployments/migration-bundle.js";
import type { PublicationInput } from "../../../src/deployments/publication.js";
import {
  type DeploymentArtifactBucket,
  R2DeploymentArtifactReader,
} from "../../../src/deployments/publication-artifact.js";
import { DeploymentPublisher } from "../../../src/deployments/publisher.js";
import { DeploymentService } from "../../../src/deployments/service.js";
import { fixture as migrationFixture } from "./production-migration-fixture.js";

/** Real PostgreSQL/source/migration/binding; only cloud/compute capabilities substitute. */
export async function publicationFixture(
  databaseUrl: string,
  accountId = "1".repeat(32),
  databaseRequired = true,
) {
  const f = await migrationFixture(databaseUrl, {
    accountId,
    databaseRequired,
  });
  try {
    await f.db
      .update(schema.developmentCheckpoints)
      .set({ reason: "manual" })
      .where(eq(schema.developmentCheckpoints.id, f.checkpointId));
    if (databaseRequired) await f.service().migrate(f.deploymentId);
    await f.db
      .update(schema.projects)
      .set({ desiredDeploymentId: f.deploymentId })
      .where(eq(schema.projects.id, f.projectId));
    const run = await f.run();
    if (databaseRequired && !run) throw new Error("Missing migration run");
    const payload = buildPayload(
      {
        version: 1,
        compatibilityDate: "2026-10-01",
        compatibilityFlags: [],
        modules: [
          {
            path: "index.js",
            bytes: Buffer.from(
              'import {marker} from "./chunk.js"; export default {async fetch(request,env) {if(new URL(request.url).pathname === "/auth") {const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.BETTER_AUTH_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("synthetic-session"));return Response.json({origin:env.VIBEEASY_APP_ORIGIN,signature:Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,"0")).join("")});} if(new URL(request.url).pathname === "/health") return Response.json({status:"ok"}); return new Response(marker)}};',
            ).toString("base64"),
          },
          {
            path: "chunk.js",
            bytes: Buffer.from('export const marker="owned-fixture";').toString(
              "base64",
            ),
          },
        ],
        assets: [
          {
            path: "index.html",
            bytes: Buffer.from("<html>owned-fixture</html>").toString("base64"),
          },
          {
            path: "assets/main.css",
            bytes: Buffer.from("body{color:red}").toString("base64"),
          },
        ],
      },
      DEFAULT_QUOTA_POLICY.deployments,
    );
    const bytes = Buffer.from(JSON.stringify(payload));
    const content = {
      version: 1 as const,
      deploymentId: f.deploymentId,
      checkpointId: f.checkpointId,
      sourceBackupId: f.sourceBackupId,
      backupSha256: "b".repeat(64),
      gitCommitSha: "a".repeat(40),
      publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
      payloadSha256: digest(bytes),
      sizeBytes: bytes.length,
      migrationManifest: run?.manifest ?? [],
      migrationManifestSha256:
        run?.manifestSha256 ?? migrationBundle([]).sha256,
    };
    const artifact = {
      ...content,
      objectKey: artifactKey(f.deploymentId),
      fingerprint: artifactFingerprint(content),
    };
    await f.db.insert(schema.deploymentBuildArtifacts).values({
      deploymentId: f.deploymentId,
      projectId: f.projectId,
      checkpointId: f.checkpointId,
      sourceBackupId: f.sourceBackupId,
      fingerprint: artifact.fingerprint,
      objectKey: artifact.objectKey,
      sizeBytes: artifact.sizeBytes,
      descriptor: artifact,
    });
    await f.db.insert(schema.deploymentSteps).values(
      ["build", "database", "migrate"].map((key) => ({
        deploymentId: f.deploymentId,
        key: key as "build" | "database" | "migrate",
        status:
          !databaseRequired && key !== "build"
            ? ("skipped" as const)
            : ("succeeded" as const),
      })),
    );
    const read = vi.fn(async () => payload);
    let state: "missing" | "mismatch" | "ready" = "missing";
    const inspect = vi.fn(async () =>
      state === "ready"
        ? {
            status: "ready" as const,
            receipt: { tag: "owned-provider-tag", etag: "exact-code-etag" },
          }
        : { status: state },
    );
    const prepare = vi.fn(async () => "private-completion-token");
    const upload = vi.fn(
      async (
        _input: PublicationInput,
        _token: string,
        _signal: AbortSignal,
      ) => {
        state = "ready";
      },
    );
    const provider = {
      accountId,
      namespace: "e2e-owned-publication",
      inspect,
      prepare,
      upload,
    };
    const publisher = new DeploymentPublisher(
      f.db,
      provider,
      { read },
      DEFAULT_RUNTIME_CONFIG.deployments.deploymentTimeoutMs,
    );
    const context = {
      deploymentId: f.deploymentId,
      projectId: f.projectId,
      checkpointId: f.checkpointId,
    };
    const candidate = async () =>
      (
        await f.db
          .select()
          .from(schema.deploymentCandidates)
          .where(eq(schema.deploymentCandidates.deploymentId, f.deploymentId))
      )[0];
    const cleanup = async () => {
      await f.db
        .delete(schema.deploymentActivations)
        .where(eq(schema.deploymentActivations.projectId, f.projectId));
      await f.db
        .delete(schema.deploymentCandidates)
        .where(eq(schema.deploymentCandidates.deploymentId, f.deploymentId));
      await f.cleanup();
    };
    return {
      ...f,
      migrationRead: f.read,
      cleanup,
      artifact,
      payload,
      bytes,
      read,
      provider,
      publisher,
      context,
      candidate,
      setState: (value: typeof state) => {
        state = value;
      },
      deploymentService: new DeploymentService(f.db, { publish: publisher }),
      r2Reader: (bucket: DeploymentArtifactBucket) =>
        new R2DeploymentArtifactReader(
          bucket,
          DEFAULT_QUOTA_POLICY.deployments,
        ),
    };
  } catch (error) {
    await f.cleanup();
    throw error;
  }
}
