import { createHash } from "node:crypto";
import type { SourceBackupRecord } from "../development-source-backups/record.js";
import { SourceBackupRecordSchema } from "../development-source-backups/record.js";
import { enrichError, projectPrivateError, VibeEasyError } from "../errors.js";
import type { IOperationDeadline } from "../ide/operation-deadline.js";
import { SourceArchiveCancelled } from "../projects/source-archive-cancelled.js";
import { SOURCE_BACKUP_STORAGE } from "./source-backups.js";

/** Verify SDK-owned immutable bytes without collecting the archive in Worker memory. */
export class SourceBackupStore {
  constructor(
    private readonly bucket: R2Bucket,
    private readonly observation?: {
      captureFailure: (cause: unknown) => string | undefined;
      retain?: (work: Promise<unknown>) => void;
    },
  ) {}

  /** Exact-size private archive transport, with backpressure and no whole-body buffer. */
  async open(
    record: SourceBackupRecord,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const key = `${SOURCE_BACKUP_STORAGE.prefix}${record.id}.tar.zst`;
    const selected = (cause: unknown) => {
      const projected = projectPrivateError(cause, [
        key,
        record.id,
        record.dir,
      ]);
      Object.assign(projected.exception, projected.evidence.nodes[0]?.fields);
      return projected.exception;
    };
    const failure = (phase: string, cause: unknown) =>
      new VibeEasyError("source.unavailable", {
        cause: selected(cause),
        diagnostic: { phase },
      });
    const report = (cause: unknown): string | undefined => {
      try {
        return this.observation?.captureFailure(cause);
      } catch {
        return undefined; /* Diagnostics cannot change transfer settlement. */
      }
    };
    const retain = (work: Promise<unknown>) => {
      try {
        this.observation?.retain?.(work);
      } catch {
        /* Work still handles its own rejection. */
      }
    };
    if (signal.aborted) throw new SourceArchiveCancelled();
    if (!SourceBackupRecordSchema.safeParse(record).success)
      throw failure(
        "source.archive_record",
        new Error("source_archive_record_invalid"),
      );
    let object: R2ObjectBody | null;
    try {
      object = await this.bucket.get(key);
    } catch (cause) {
      throw failure("source.archive_get", cause);
    }
    if (!object) {
      if (signal.aborted) throw new SourceArchiveCancelled();
      throw failure(
        "source.archive_missing",
        new Error("source_archive_object_missing"),
      );
    }
    if (object.size !== record.size || signal.aborted) {
      const primary = signal.aborted
        ? new SourceArchiveCancelled()
        : failure(
            "source.archive_metadata",
            new Error("source_archive_object_size_mismatch"),
          );
      try {
        await object.body.cancel();
      } catch (cause) {
        const cleanup = failure("source.archive_cleanup", cause);
        if (primary instanceof SourceArchiveCancelled) report(cleanup);
        else
          throw new VibeEasyError("source.unavailable", {
            cause: new AggregateError(
              [primary, cleanup],
              "Source archive metadata and cleanup failed",
              { cause: primary },
            ),
            diagnostic: { phase: "source.archive_metadata" },
          });
      }
      throw primary;
    }
    let reader: ReadableStreamDefaultReader<Uint8Array>;
    try {
      reader = object.body.getReader();
    } catch (cause) {
      throw failure("source.archive_open", cause);
    }
    let bytes = 0,
      settled = false;
    let abort: () => void;
    const detach = () => signal.removeEventListener("abort", abort);
    const cleanup = async (primary?: unknown, origin?: string) => {
      detach();
      const reportCleanup = (cause: unknown) => {
        // An errored stream rejects cancel with its already-reported read error.
        if (cause === primary) return;
        const error = failure("source.archive_cleanup", cause);
        if (origin) enrichError(error, { origin_error_id: origin });
        report(error);
      };
      try {
        await reader.cancel();
      } catch (cause) {
        reportCleanup(cause);
      } finally {
        try {
          reader.releaseLock();
        } catch (cause) {
          reportCleanup(cause);
        }
      }
    };
    return new ReadableStream<Uint8Array>(
      {
        start(controller) {
          abort = () => {
            if (settled) return;
            settled = true;
            detach();
            controller.error(new SourceArchiveCancelled());
            retain(cleanup());
          };
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) abort();
        },
        async pull(controller) {
          let phase = "source.archive_read";
          try {
            const result = await reader.read();
            if (settled) return;
            phase = "source.archive_integrity";
            if (result.done) {
              if (bytes !== record.size)
                throw new Error("source_archive_size_mismatch");
              phase = "source.archive_cleanup";
              reader.releaseLock();
              settled = true;
              detach();
              controller.close();
            } else {
              bytes += result.value.byteLength;
              if (bytes > record.size)
                throw new Error("source_archive_size_exceeded");
              controller.enqueue(result.value);
            }
          } catch (cause) {
            if (settled) return;
            settled = true;
            detach();
            const error = failure(phase, cause);
            const origin = report(error);
            controller.error(error);
            const work = cleanup(cause, origin);
            retain(work);
            await work;
          }
        },
        async cancel() {
          if (settled) return;
          settled = true;
          const work = cleanup();
          retain(work);
          await work;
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
