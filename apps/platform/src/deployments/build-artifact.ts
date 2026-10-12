import { createHash } from "node:crypto";
import type { QuotaPolicy } from "@vibeeasy/config";
import { z } from "zod";
import { MIGRATION_LIMITS } from "./migration-bundle.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";

export const buildFailure = (
  reason: string,
  outcome: "never" | "unknown" = "never",
) => new DeploymentPhaseFailure(outcome, new Error(reason));
export const digest = (bytes: Uint8Array | string) =>
  createHash("sha256").update(bytes).digest("hex");
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const path = z
  .string()
  .max(1024)
  .regex(/^[A-Za-z0-9_@+.,/[\]-]+$/)
  .refine(
    (value) =>
      !value.startsWith("/") &&
      value
        .split("/")
        .every((part) => part !== "." && part !== ".." && part !== ""),
  );
const file = z.strictObject({
  path,
  bytes: z
    .string()
    .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/),
});
export const BuildPayloadSchema = z.strictObject({
  version: z.literal(1),
  compatibilityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  compatibilityFlags: z
    .array(
      z
        .string()
        .regex(/^[a-z0-9_]+$/)
        .max(100),
    )
    .max(64),
  modules: z.array(file),
  assets: z.array(file),
});
export type BuildPayload = z.infer<typeof BuildPayloadSchema>;
export interface BuildProvenance {
  deploymentId: string;
  checkpointId: string;
  sourceBackupId: string;
  backupSha256: string;
  gitCommitSha: string;
  publicUrl: string;
}
export const BuildArtifactSchema = z.strictObject({
  version: z.literal(1),
  deploymentId: z.uuid(),
  checkpointId: z.uuid(),
  sourceBackupId: z.uuid(),
  backupSha256: hash,
  gitCommitSha: z.string().regex(/^[0-9a-f]{40}$/),
  publicUrl: z
    .url()
    .max(261)
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === "https:" && value === url.origin;
    }),
  payloadSha256: hash,
  fingerprint: hash,
  sizeBytes: z.number().int().positive(),
  objectKey: z.string(),
  migrationManifest: z
    .array(
      z.strictObject({
        name: z.string().regex(/^\d{4}_[a-z0-9_]+\.sql$/),
        sha256: hash,
        sizeBytes: z.number().int().positive().max(MIGRATION_LIMITS.fileBytes),
      }),
    )
    .max(MIGRATION_LIMITS.count),
  migrationManifestSha256: hash,
});
export type BuildArtifact = z.infer<typeof BuildArtifactSchema>;
export function artifactKey(deploymentId: string) {
  return `deployment-build/v1/${z.uuid().parse(deploymentId)}.json`;
}
/** Validate customer output before accepting bytes or persisting provenance. */
export function buildPayload(
  input: unknown,
  quota: QuotaPolicy["deployments"],
): BuildPayload {
  const value = BuildPayloadSchema.parse(input);
  if (
    value.modules.length + value.assets.length > quota.maxBuildFiles ||
    !value.modules.some(
      (entry) => entry.path === "index.js" && entry.bytes.length > 0,
    ) ||
    !value.assets.some(
      (entry) => entry.path === "index.html" && entry.bytes.length > 0,
    )
  )
    throw buildFailure("build_outputs_missing");
  let total = 0;
  for (const files of [value.modules, value.assets]) {
    const names = new Set<string>();
    for (const entry of files) {
      const bytes = Buffer.from(entry.bytes, "base64");
      total += bytes.length;
      if (
        names.has(entry.path) ||
        bytes.toString("base64") !== entry.bytes ||
        bytes.length > quota.maxBuildFileBytes ||
        total > quota.maxBuildArtifactBytes
      )
        throw buildFailure("build_artifact_bounds");
      names.add(entry.path);
    }
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }
  return value;
}
export function artifactFingerprint(
  artifact: Omit<BuildArtifact, "fingerprint" | "objectKey">,
): string {
  return digest(JSON.stringify(artifact));
}
export function verifyArtifact(
  input: unknown,
  provenance: BuildProvenance,
): BuildArtifact {
  const value = BuildArtifactSchema.parse(input);
  for (const key of [
    "deploymentId",
    "checkpointId",
    "sourceBackupId",
    "backupSha256",
    "gitCommitSha",
    "publicUrl",
  ] as const)
    if (value[key] !== provenance[key])
      throw buildFailure("build_provenance_drift");
  const { fingerprint, objectKey, ...content } = value;
  if (
    objectKey !== artifactKey(provenance.deploymentId) ||
    fingerprint !== artifactFingerprint(content) ||
    digest(JSON.stringify(value.migrationManifest)) !==
      value.migrationManifestSha256
  )
    throw buildFailure("build_fingerprint_drift");
  return value;
}
