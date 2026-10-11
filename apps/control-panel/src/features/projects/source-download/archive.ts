import type { ConversionResult } from "./conversion.worker.js";
import {
  fail,
  type SourceArchiveMetadata,
  SourceDownloadError,
  validateArchiveMetadata,
} from "./errors.js";

/** Task 391 supplies its authenticated stream and recorded metadata. Never
 * buffers a response before validating its advertised size, and never retries.
 * Caller owns the eventual Blob save/object URL and account/Project AbortSignal.
 */
export async function checkpointArchiveToZip(
  body: ReadableStream<Uint8Array>,
  metadata: SourceArchiveMetadata,
  signal: AbortSignal,
): Promise<Blob> {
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
    worker = new Worker(new URL("./conversion.worker.ts", import.meta.url), {
      type: "module",
    });
    const ownedWorker = worker;
    return await new Promise<Blob>((resolve, reject) => {
      const abort = () => {
        detach();
        reject(new SourceDownloadError("cancelled"));
      };
      const detach = () => signal.removeEventListener("abort", abort);
      signal.addEventListener("abort", abort, { once: true });
      ownedWorker.onmessage = (event: MessageEvent<ConversionResult>) => {
        detach();
        if (signal.aborted) reject(new SourceDownloadError("cancelled"));
        else if ("blob" in event.data) resolve(event.data.blob);
        else reject(new SourceDownloadError(event.data.code));
      };
      ownedWorker.onerror = (event) => {
        event.preventDefault();
        detach();
        reject(new SourceDownloadError("unavailable"));
      };
      ownedWorker.onmessageerror = () => {
        detach();
        reject(new SourceDownloadError("unavailable"));
      };
      if (signal.aborted) {
        detach();
        abort();
        return;
      }
      try {
        ownedWorker.postMessage({ bytes, metadata }, [bytes.buffer]);
      } catch {
        detach();
        reject(new SourceDownloadError("unavailable"));
      }
    });
  } catch (error) {
    if (signal.aborted) fail("cancelled");
    if (error instanceof SourceDownloadError) throw error;
    return fail("unavailable");
  } finally {
    worker?.terminate();
    if (reader) {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    } else await body.cancel().catch(() => {});
  }
}
