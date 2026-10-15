import { SourceConversionFailure } from "./diagnostics.js";
import {
  fail,
  type SourceArchiveMetadata,
  SourceDownloadError,
  validateArchiveMetadata,
} from "./errors.js";
import { ConversionResultSchema } from "./protocol.js";

/** Task 391 supplies its authenticated stream and recorded metadata. Never
 * buffers a response before validating its advertised size, and never retries.
 * Caller owns the eventual Blob save/object URL and account/Project AbortSignal.
 */
export async function checkpointArchiveToZip(
  body: ReadableStream<Uint8Array>,
  metadata: SourceArchiveMetadata,
  signal: AbortSignal,
): Promise<Blob> {
  const attemptId = crypto.randomUUID();
  let phase: "transfer.read" | "worker.start" = "transfer.read";
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let worker: Worker | undefined;
  try {
    validateArchiveMetadata(metadata);
    if (signal.aborted) fail("cancelled");
    const bytes = new Uint8Array(metadata.size);
    reader = body.getReader();
    const cancel = () => {
      void reader?.cancel().catch(() => {});
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      let offset = 0;
      while (true) {
        const chunk = await reader.read();
        if (signal.aborted) fail("cancelled");
        if (chunk.done) break;
        if (offset + chunk.value.length > bytes.length) fail("integrity");
        bytes.set(chunk.value, offset);
        offset += chunk.value.length;
      }
      if (offset !== bytes.length) fail("integrity");
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    if (signal.aborted) fail("cancelled");
    if (typeof Worker !== "function") fail("unavailable");
    phase = "worker.start";
    worker = new Worker(new URL("./conversion.worker.ts", import.meta.url), {
      type: "module",
    });
    const ownedWorker = worker;
    return await new Promise<Blob>((resolve, reject) => {
      let settled = false;
      const abort = () => {
        if (settled) return;
        detach();
        reject(new SourceDownloadError("cancelled"));
      };
      const detach = () => {
        settled = true;
        signal.removeEventListener("abort", abort);
      };
      signal.addEventListener("abort", abort, { once: true });
      ownedWorker.onmessage = (event: MessageEvent<unknown>) => {
        if (settled) return;
        detach();
        if (signal.aborted) reject(new SourceDownloadError("cancelled"));
        else {
          const result = ConversionResultSchema.safeParse(event.data);
          if (!result.success)
            reject(
              new SourceConversionFailure(
                "worker.protocol",
                result.error,
                undefined,
                attemptId,
              ),
            );
          else if ("blob" in result.data) resolve(result.data.blob);
          else if ("code" in result.data)
            reject(new SourceDownloadError(result.data.code));
          else if (result.data.diagnostic.attempt_id !== attemptId)
            reject(
              new SourceConversionFailure(
                "worker.protocol",
                undefined,
                undefined,
                attemptId,
              ),
            );
          else
            reject(
              new SourceConversionFailure(
                result.data.diagnostic.phase,
                undefined,
                result.data.diagnostic,
              ),
            );
        }
      };
      ownedWorker.onerror = (event) => {
        event.preventDefault();
        if (settled) return;
        detach();
        reject(
          new SourceConversionFailure(
            "worker.error",
            event.error,
            undefined,
            attemptId,
          ),
        );
      };
      ownedWorker.onmessageerror = () => {
        if (settled) return;
        detach();
        reject(
          new SourceConversionFailure(
            "worker.message",
            undefined,
            undefined,
            attemptId,
          ),
        );
      };
      if (signal.aborted) {
        abort();
        return;
      }
      try {
        ownedWorker.postMessage({ bytes, metadata, attempt_id: attemptId }, [
          bytes.buffer,
        ]);
      } catch (cause) {
        detach();
        reject(
          new SourceConversionFailure(
            "worker.post",
            cause,
            undefined,
            attemptId,
          ),
        );
      }
    });
  } catch (error) {
    if (signal.aborted) fail("cancelled");
    if (error instanceof SourceDownloadError) throw error;
    if (phase === "transfer.read")
      throw new SourceDownloadError("unavailable", { cause: error });
    throw new SourceConversionFailure(phase, error, undefined, attemptId);
  } finally {
    worker?.terminate();
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    } else await body.cancel().catch(() => {});
  }
}
