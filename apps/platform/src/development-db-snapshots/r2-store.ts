import { boundedSnapshotStream } from "./stream.js";
import type { DevelopmentDbSnapshotStore, SnapshotObject } from "./types.js";

function hex(bytes: ArrayBuffer | undefined): string | null {
  return bytes
    ? Array.from(new Uint8Array(bytes), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("")
    : null;
}

function objectInfo(object: R2Object): SnapshotObject {
  return {
    sizeBytes: object.size,
    sha256: hex(object.checksums.sha256) ?? "",
    formatVersion: Number(object.customMetadata?.format_version),
  };
}

/** R2 binding stays behind an internal immutable, checksum-checked port. */
export class R2DevelopmentDbSnapshotStore
  implements DevelopmentDbSnapshotStore
{
  constructor(private readonly bucket: R2Bucket) {}

  async putIfAbsent(
    key: string,
    source: ReadableStream<Uint8Array>,
    expected: SnapshotObject,
    maxBytes: number,
    timeoutMs: number,
  ): Promise<void> {
    if (expected.sizeBytes < 1 || expected.sizeBytes > maxBytes) {
      await source.cancel();
      throw new Error("snapshot_size_invalid");
    }
    const existing = await this.bucket.head(key);
    if (existing) {
      await source.cancel();
      if (!sameObject(objectInfo(existing), expected))
        throw new Error("snapshot_existing_object_mismatch");
      return;
    }
    const bounded = boundedSnapshotStream(
      source,
      expected.sizeBytes,
      maxBytes,
      timeoutMs,
    );
    try {
      const body = bounded.stream.pipeThrough(
        new FixedLengthStream(expected.sizeBytes),
      );
      const object = await this.bucket.put(key, body, {
        onlyIf: new Headers({ "If-None-Match": "*" }),
        sha256: expected.sha256,
        customMetadata: { format_version: String(expected.formatVersion) },
        httpMetadata: { contentType: "application/sql" },
      });
      // null means another writer won the immutable conditional put.
      if (object && !sameObject(objectInfo(object), expected))
        throw new Error("snapshot_upload_integrity_mismatch");
      if (!object) await body.cancel().catch(() => {});
    } finally {
      bounded.dispose();
    }
  }

  async head(key: string): Promise<SnapshotObject | null> {
    const object = await this.bucket.head(key);
    return object ? objectInfo(object) : null;
  }

  async get(key: string) {
    const object = await this.bucket.get(key);
    if (!object) return null;
    return { object: objectInfo(object), stream: object.body };
  }
}

export function sameObject(
  actual: SnapshotObject | null,
  expected: SnapshotObject,
): boolean {
  return (
    !!actual &&
    actual.sizeBytes === expected.sizeBytes &&
    actual.sha256 === expected.sha256 &&
    actual.formatVersion === expected.formatVersion
  );
}
