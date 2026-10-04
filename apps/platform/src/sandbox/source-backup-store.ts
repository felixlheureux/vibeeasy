import type { SourceBackupRecord } from "../development-source-backups/record.js";
import type { IOperationDeadline } from "../ide/operation-deadline.js";
import { SOURCE_BACKUP_STORAGE } from "./source-backups.js";

/** Verify SDK-owned immutable bytes without collecting the archive in Worker memory. */
export class SourceBackupStore {
  constructor(private readonly bucket: R2Bucket) {}

  async verify(
    record: SourceBackupRecord,
    deadline: IOperationDeadline,
  ): Promise<boolean> {
    deadline.ensureHeadroom();
    const object = await this.bucket.get(
      `${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`,
    );
    if (!object) return false;
    if (object.size !== record.size) {
      await object.body.cancel();
      return false;
    }
    let bytes = 0;
    let controller: TransformStreamDefaultController<Uint8Array> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const remainingMs = deadline.remainingMs();
      const bounded = new TransformStream<Uint8Array, Uint8Array>({
        start(value) {
          controller = value;
        },
        transform(chunk, value) {
          bytes += chunk.byteLength;
          if (bytes > record.size)
            throw new Error("source_backup_size_exceeded");
          value.enqueue(chunk);
        },
        flush() {
          if (bytes !== record.size)
            throw new Error("source_backup_size_mismatch");
        },
      });
      timer = setTimeout(
        () =>
          controller?.error(new Error("source_backup_verification_deadline")),
        remainingMs,
      );
      const digest = new crypto.DigestStream("SHA-256");
      const [, hash] = await Promise.all([
        object.body.pipeThrough(bounded).pipeTo(digest),
        digest.digest,
      ]);
      deadline.ensureHeadroom();
      return (
        Array.from(new Uint8Array(hash), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("") === record.sha256
      );
    } finally {
      clearTimeout(timer);
      if (!object.body.locked) await object.body.cancel().catch(() => {});
    }
  }
}
