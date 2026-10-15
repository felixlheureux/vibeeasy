import {
  formatDeploymentId,
  formatProjectId,
  parseDeploymentId,
  parseProjectId,
  productionCandidateScriptName,
} from "@vibeeasy/contracts";
import { enrichError } from "../errors.js";
import type { BuildArtifact, BuildPayload } from "./build-artifact.js";
import { digest } from "./build-artifact.js";
import { DeploymentPhaseFailure } from "./phase-failure.js";
import type { ProductionDatabaseBinding } from "./production-database-binding.js";

export const publicationFailure = (
  reason: string,
  outcome: "never" | "unknown" | "safe" = "unknown",
  cause?: unknown,
) =>
  enrichError(new DeploymentPhaseFailure(outcome, cause ?? new Error(reason)), {
    phase: "production_publication",
    provider_failure_kind: reason,
  });

/** No mutable names, truncated IDs, retry suffixes or environment ambiguity. */
export function userWorkerCandidateName(
  projectId: string,
  deploymentId: string,
) {
  const project = formatProjectId(projectId);
  const deployment = formatDeploymentId(deploymentId);
  parseProjectId(project);
  parseDeploymentId(deployment);
  return productionCandidateScriptName(project, deployment);
}
/** Transient runtime-only inputs; never artifact, receipt or build metadata. */
export interface LiveAppAuth {
  secret: string;
  origin: string;
}
export type LiveAppAuthResolver = (projectId: string) => Promise<LiveAppAuth>;

export interface PublicationInput {
  projectId: string;
  artifact: BuildArtifact;
  payload: BuildPayload;
  database?: ProductionDatabaseBinding;
  auth?: LiveAppAuth;
}
export interface CandidateReceipt {
  tag: string;
  etag: string;
}
export interface ProductionPublisher {
  readonly accountId: string;
  readonly namespace: string;
  inspect(
    input: PublicationInput,
    signal: AbortSignal,
  ): Promise<
    | { status: "missing" | "mismatch" }
    | { status: "ready"; receipt: CandidateReceipt }
  >;
  /** Preparation never uploads a script; its content-addressed assets are safely reusable. */
  prepare(input: PublicationInput, signal: AbortSignal): Promise<string>;
  upload(
    input: PublicationInput,
    completionToken: string,
    signal: AbortSignal,
  ): Promise<void>;
}
export interface DeploymentArtifactReader {
  read(artifact: BuildArtifact, signal: AbortSignal): Promise<BuildPayload>;
}
export function candidateAssetManifest(input: PublicationInput) {
  const script = userWorkerCandidateName(
    input.projectId,
    input.artifact.deploymentId,
  );
  return Object.fromEntries(
    input.payload.assets.map((asset) => [
      `/${asset.path}`,
      {
        // Namespace-wide assets are isolated to this exact candidate and MIME path.
        hash: digest(
          Buffer.concat([
            Buffer.from(`${script}/${asset.path}\0`),
            Buffer.from(asset.bytes, "base64"),
          ]),
        ).slice(0, 32),
        size: Buffer.from(asset.bytes, "base64").length,
      },
    ]),
  );
}
export function candidateTags(input: PublicationInput): string[] {
  return [
    "managed-by-vibeeasy",
    "resource-role-candidate-v1",
    `project-${formatProjectId(input.projectId)}`,
    `deployment-${formatDeploymentId(input.artifact.deploymentId)}`,
    `checkpoint-${input.artifact.checkpointId}`,
    `artifact-${input.artifact.fingerprint}`,
    `assets-${digest(JSON.stringify(candidateAssetManifest(input)))}`,
  ];
}

/** Collection bound and abort apply while reading, including stalled streams. */
export async function publicationBytes(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!stream) throw publicationFailure("publication_body_missing");
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const abort = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw publicationFailure("publication_body_limit");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return bytes;
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
