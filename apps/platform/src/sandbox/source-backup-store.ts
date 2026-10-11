import { createHash } from "node:crypto";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "../ide/operation-deadline.js";
import { SOURCE_BACKUP_STORAGE } from "./source-backups.js";

/** Verify SDK-owned immutable bytes without collecting the archive in Worker memory. */
export class SourceBackupStore {
  constructor(private readonly bucket: R2Bucket) {}

  /** Exact-size private archive transport, with backpressure and no whole-body buffer. */
  async open(
    record: SourceBackupRecord,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const failure = () =>
      new VibeEasyError("source.unavailable", {
        cause: new Error("source_archive_transfer_failed"),
      });
    if (!SourceBackupRecordSchema.safeParse(record).success || signal.aborted)
      throw failure();
    const object = await this.bucket
      .get(`${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`)
      .catch(() => {
        throw failure();
      });
    if (!object) throw failure();
    if (object.size !== record.size || signal.aborted) {
      await object.body.cancel().catch(() => {});
      throw failure();
    }
    const reader = object.body.getReader();
    let bytes = 0;
    let settled = false;
    let abort: () => void;
    const detach = () => signal.removeEventListener("abort", abort);
    const cancel = async () => {
      detach();
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    };
    return new ReadableStream<Uint8Array>(
      {
        start(controller) {
          abort = () => {
            if (settled) return;
            settled = true;
            controller.error(failure());
            void cancel();
          };
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) abort();
        },
        async pull(controller) {
          try {
            const result = await reader.read();
            if (settled) return;
            if (result.done) {
              if (bytes !== record.size) throw failure();
              settled = true;
              detach();
              reader.releaseLock();
              controller.close();
            } else {
              bytes += result.value.byteLength;
              if (bytes > record.size) throw failure();
              controller.enqueue(result.value);
            }
          } catch {
            if (settled) return;
            settled = true;
            controller.error(failure());
            await cancel();
          }
        },
        async cancel() {
          if (settled) return;
          settled = true;
          await cancel();
        },
      },
      { highWaterMark: 0 },
    );
  }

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
      const hash = createHash("sha256");
      await object.body.pipeThrough(bounded).pipeTo(
        new WritableStream<Uint8Array>({
          write(chunk) {
            hash.update(chunk);
          },
        }),
      );
      deadline.ensureHeadroom();
      return hash.digest("hex") === record.sha256;
    } finally {
      clearTimeout(timer);
      if (!object.body.locked) await object.body.cancel().catch(() => {});
    }
  }
}
