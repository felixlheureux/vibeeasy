import type { QuotaPolicy } from "@vibeeasy/config";
import { type BuildArtifact, buildPayload, digest } from "./build-artifact.js";
import {
  type DeploymentArtifactReader,
  publicationBytes,
  publicationFailure,
} from "./publication.js";

export interface DeploymentArtifactBucket {
  get(
    key: string,
  ): Promise<{ size: number; body: ReadableStream<Uint8Array> } | null>;
}

export class R2DeploymentArtifactReader implements DeploymentArtifactReader {
  constructor(
    private readonly bucket: DeploymentArtifactBucket,
    private readonly quota: QuotaPolicy["deployments"],
  ) {}
  async read(artifact: BuildArtifact, signal: AbortSignal) {
    if (artifact.sizeBytes > this.quota.maxBuildArtifactBytes * 2)
      throw publicationFailure("publication_artifact_bounds", "never");
    signal.throwIfAborted();
    const get = this.bucket.get(artifact.objectKey).then((object) => {
      if (signal.aborted) {
        void object?.body.cancel().catch(() => {});
        signal.throwIfAborted();
      }
      return object;
    });
    let abort: (() => void) | undefined;
    const cancelled = new Promise<never>((_resolve, reject) => {
      abort = () => reject(publicationFailure("publication_artifact_deadline"));
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
    const object = await Promise.race([get, cancelled]).finally(() => {
      if (abort) signal.removeEventListener("abort", abort);
    });
    if (!object)
      throw publicationFailure("publication_artifact_missing", "never");
    if (object.size !== artifact.sizeBytes) {
      await object.body.cancel();
      throw publicationFailure("publication_artifact_size", "never");
    }
    const bytes = await publicationBytes(
      object.body,
      artifact.sizeBytes,
      signal,
    );
    if (digest(bytes) !== artifact.payloadSha256)
      throw publicationFailure("publication_artifact_digest", "never");
    return buildPayload(
      JSON.parse(new TextDecoder().decode(bytes)),
      this.quota,
    );
  }
}
