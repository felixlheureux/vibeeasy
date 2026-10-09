import { DEFAULT_QUOTA_POLICY } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it, vi } from "vitest";
import { artifactFingerprint, artifactKey, digest } from "./build-artifact.js";
import { R2DeploymentArtifactReader } from "./publication-artifact.js";

function artifact() {
  const payload = {
    version: 1,
    compatibilityDate: "2026-10-01",
    compatibilityFlags: [],
    modules: [
      {
        path: "index.js",
        bytes: Buffer.from("export default {}").toString("base64"),
      },
    ],
    assets: [
      {
        path: "index.html",
        bytes: Buffer.from("<html></html>").toString("base64"),
      },
    ],
  };
  const bytes = Buffer.from(JSON.stringify(payload));
  const content = {
    version: 1 as const,
    deploymentId: newUuidV7(),
    checkpointId: newUuidV7(),
    sourceBackupId: newUuidV7(),
    gitCommitSha: "a".repeat(40),
    publicUrl: "https://prj-01arz3ndektsv4rrffq69g5fav.apps.example.com",
    backupSha256: "b".repeat(64),
    payloadSha256: digest(bytes),
    sizeBytes: bytes.length,
    migrationManifest: [],
    migrationManifestSha256: digest("[]"),
  };
  return {
    payload,
    bytes,
    descriptor: {
      ...content,
      objectKey: artifactKey(content.deploymentId),
      fingerprint: artifactFingerprint(content),
    },
  };
}
it("reads only the claimed bounded artifact and verifies content before decoding customer output", async () => {
  const f = artifact();
  const get = vi.fn(async () => ({
    size: f.bytes.length,
    body: new Blob([f.bytes]).stream(),
  }));
  const reader = new R2DeploymentArtifactReader(
    { get },
    DEFAULT_QUOTA_POLICY.deployments,
  );
  expect(await reader.read(f.descriptor, new AbortController().signal)).toEqual(
    f.payload,
  );
  expect(get).toHaveBeenCalledWith(f.descriptor.objectKey);
});
it.each(["missing", "size", "digest"])(
  "fails closed on %s durable artifact",
  async (kind) => {
    const f = artifact();
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(Buffer.alloc(f.bytes.length));
      },
      cancel() {
        cancelled = true;
      },
    });
    const reader = new R2DeploymentArtifactReader(
      {
        get: async () =>
          kind === "missing"
            ? null
            : {
                size: kind === "size" ? f.bytes.length + 1 : f.bytes.length,
                body,
              },
      },
      DEFAULT_QUOTA_POLICY.deployments,
    );
    if (kind === "digest") {
      // A finite corrupt object cannot be mistaken for an incomplete fetch.
      const finite = new R2DeploymentArtifactReader(
        {
          get: async () => ({
            size: f.bytes.length,
            body: new Blob([Buffer.alloc(f.bytes.length)]).stream(),
          }),
        },
        DEFAULT_QUOTA_POLICY.deployments,
      );
      await expect(
        finite.read(f.descriptor, new AbortController().signal),
      ).rejects.toThrow();
      await body.cancel();
    } else
      await expect(
        reader.read(f.descriptor, new AbortController().signal),
      ).rejects.toThrow();
    if (kind === "size") expect(cancelled).toBe(true);
  },
);
it("aborts stalled R2 acquisition and cancels a late arriving body", async () => {
  const f = artifact(),
    abort = new AbortController();
  let complete:
    | ((value: { size: number; body: ReadableStream<Uint8Array> }) => void)
    | undefined;
  const get = new Promise<{ size: number; body: ReadableStream<Uint8Array> }>(
    (resolve) => {
      complete = resolve;
    },
  );
  const reader = new R2DeploymentArtifactReader(
    { get: () => get },
    DEFAULT_QUOTA_POLICY.deployments,
  );
  const read = reader.read(f.descriptor, abort.signal);
  abort.abort();
  await expect(read).rejects.toThrow();
  let cancelled = false;
  complete?.({
    size: f.bytes.length,
    body: new ReadableStream({
      cancel() {
        cancelled = true;
      },
    }),
  });
  await get;
  expect(cancelled).toBe(true);
});
