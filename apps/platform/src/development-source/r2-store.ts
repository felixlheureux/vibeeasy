import { createHash } from "node:crypto";
import { DEFAULT_QUOTA_POLICY, type QuotaPolicy } from "@vibeeasy/config";
import { z } from "zod";
import {
  encodeSourceManifest,
  parseSourceManifest,
  type SourceManifest,
  type SourceManifestEntry,
} from "./manifest.js";

const digest = z.string().regex(/^[0-9a-f]{64}$/);
const project = z.uuid();
const absent = new Headers({ "If-None-Match": "*" });

/** Internal identity only. No caller-supplied R2 key crosses this port. */
export type SourceRevision = { revision: string; manifest: SourceManifest };
export type OpenCapturedFile = (
  entry: SourceManifestEntry,
) => Promise<ReadableStream<Uint8Array>>;

function keys(projectId: string) {
  const id = project.parse(projectId);
  const prefix = `development-source/v1/${id}/`;
  return {
    file: (sha256: string) => `${prefix}files/${digest.parse(sha256)}`,
    manifest: (revision: string) =>
      `${prefix}manifests/${digest.parse(revision)}.json`,
  };
}

function hex(bytes: ArrayBuffer | undefined): string | null {
  return bytes ? Buffer.from(bytes).toString("hex") : null;
}

export class SourceRevisionStoreError extends Error {
  constructor(
    readonly phase: string,
    cause: unknown,
  ) {
    super(`Source revision ${phase} failed`, { cause });
  }
}

function fail(phase: string, cause: unknown): never {
  throw new SourceRevisionStoreError(phase, cause);
}

function verifiedStream(
  source: ReadableStream<Uint8Array>,
  size: number,
  sha256: string,
): ReadableStream<Uint8Array> {
  let received = 0;
  const hash = createHash("sha256");
  return source.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > size) throw new Error("source_file_size_exceeded");
        hash.update(chunk);
        controller.enqueue(chunk);
      },
      flush() {
        if (received !== size) throw new Error("source_file_size_mismatch");
        if (hash.digest("hex") !== sha256)
          throw new Error("source_file_checksum_mismatch");
      },
    }),
  );
}

async function drain(stream: ReadableStream<Uint8Array>): Promise<void> {
  await stream.pipeTo(new WritableStream<Uint8Array>({ write() {} }));
}

/** R2 binding only; authorization and SQL publication belong to the caller's domain service. */
export class R2SourceRevisionStore {
  constructor(
    private readonly bucket: R2Bucket,
    private readonly quota: QuotaPolicy["workspace"] = DEFAULT_QUOTA_POLICY.workspace,
  ) {}

  private async verifyObject(
    key: string,
    size: number,
    sha256: string,
  ): Promise<boolean> {
    const object = await this.bucket.get(key);
    if (!object) return false;
    if (object.size !== size || hex(object.checksums.sha256) !== sha256) {
      await object.body.cancel();
      fail("object_integrity", new Error("source_object_metadata_mismatch"));
    }
    try {
      await drain(verifiedStream(object.body, size, sha256));
    } catch (cause) {
      fail("object_integrity", cause);
    }
    return true;
  }

  private async putFile(
    key: string,
    entry: SourceManifestEntry,
    open: OpenCapturedFile,
  ): Promise<void> {
    if (await this.verifyObject(key, entry.size, entry.sha256)) return;
    let source: ReadableStream<Uint8Array>;
    try {
      source = await open(entry);
    } catch (cause) {
      fail("file_open", cause);
    }
    const body = verifiedStream(source, entry.size, entry.sha256);
    try {
      const object = await this.bucket.put(
        key,
        body.pipeThrough(new FixedLengthStream(entry.size)),
        {
          onlyIf: absent,
          sha256: entry.sha256,
        },
      );
      if (
        object &&
        (object.size !== entry.size ||
          hex(object.checksums.sha256) !== entry.sha256)
      )
        fail("file_put", new Error("source_file_put_mismatch"));
    } catch (cause) {
      // A rejected put may have committed. Reconcile its immutable key before returning.
      try {
        if (await this.verifyObject(key, entry.size, entry.sha256)) return;
      } catch (inspection) {
        fail(
          "file_put_unknown",
          new AggregateError(
            [cause, inspection],
            "Source file put and inspection failed",
            { cause },
          ),
        );
      }
      fail("file_put_unknown", cause);
    } finally {
      if (!body.locked) await body.cancel().catch(() => {});
    }
    if (!(await this.verifyObject(key, entry.size, entry.sha256)))
      fail("file_put_unknown", new Error("source_file_missing_after_put"));
  }

  /** Full captured manifest, then file objects, then manifest. No business head is advanced. */
  async ensureRevision(
    projectId: string,
    entries: readonly unknown[],
    open: OpenCapturedFile,
    previousRevision?: string,
  ): Promise<SourceRevision> {
    const key = keys(projectId);
    const encoded = await encodeSourceManifest(entries, this.quota);
    if (previousRevision === encoded.revision) {
      // A verified prior revision is the no-op fast path, without per-file HEADs.
      const prior = await this.readManifest(projectId, previousRevision);
      if (prior) return prior;
    }
    for (const entry of encoded.manifest.entries)
      await this.putFile(key.file(entry.sha256), entry, open);
    const manifestKey = key.manifest(encoded.revision);
    if (
      !(await this.verifyObject(
        manifestKey,
        encoded.bytes.length,
        encoded.revision,
      ))
    ) {
      try {
        await this.bucket.put(manifestKey, encoded.bytes, {
          onlyIf: absent,
          sha256: encoded.revision,
          httpMetadata: { contentType: "application/json" },
        });
      } catch (cause) {
        let present: boolean;
        try {
          present = await this.verifyObject(
            manifestKey,
            encoded.bytes.length,
            encoded.revision,
          );
        } catch (inspection) {
          fail(
            "manifest_put_unknown",
            new AggregateError(
              [cause, inspection],
              "Source manifest put and inspection failed",
              { cause },
            ),
          );
        }
        if (!present) fail("manifest_put_unknown", cause);
      }
    }
    const stored = await this.readManifest(projectId, encoded.revision);
    if (!stored)
      fail(
        "manifest_put_unknown",
        new Error("source_manifest_missing_after_put"),
      );
    return stored;
  }

  async readManifest(
    projectId: string,
    revision: string,
  ): Promise<SourceRevision | null> {
    const object = await this.bucket.get(keys(projectId).manifest(revision));
    if (!object) return null;
    if (object.size > this.quota.maxSourceManifestBytes) {
      await object.body.cancel();
      fail("manifest_read", new Error("source_manifest_size_exceeded"));
    }
    try {
      const bytes = new Uint8Array(
        await new Response(
          verifiedStream(object.body, object.size, revision),
        ).arrayBuffer(),
      );
      const parsed = await parseSourceManifest(bytes, this.quota);
      if (parsed.revision !== revision)
        throw new Error("source_manifest_digest_mismatch");
      return parsed;
    } catch (cause) {
      fail("manifest_read", cause);
    }
  }

  async openFile(
    projectId: string,
    revision: string,
    path: string,
  ): Promise<ReadableStream<Uint8Array>> {
    const selected = await this.readManifest(projectId, revision);
    if (!selected)
      fail("manifest_missing", new Error("source_manifest_missing"));
    const entry = selected.manifest.entries.find((item) => item.path === path);
    if (!entry) fail("file_missing", new Error("source_file_not_in_manifest"));
    const object = await this.bucket.get(keys(projectId).file(entry.sha256));
    if (!object) fail("file_missing", new Error("source_file_object_missing"));
    if (
      object.size !== entry.size ||
      hex(object.checksums.sha256) !== entry.sha256
    ) {
      await object.body.cancel();
      fail("file_read", new Error("source_file_metadata_mismatch"));
    }
    return verifiedStream(object.body, entry.size, entry.sha256);
  }
}
