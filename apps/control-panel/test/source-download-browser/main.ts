import { checkpointArchiveToZip } from "../../src/features/projects/source-download/archive.js";
import { SourceDownloadError } from "../../src/features/projects/source-download/errors.js";

export async function run(url: string, sha256: string, abortDuringCodec = false) {
  const response = await fetch(url);
  const size = Number(response.headers.get("content-length"));
  if (!response.body) throw new Error("Fixture body absent");
  const abort = new AbortController();
  let workers = 0;
  let terminated = 0;
  const NativeWorker = window.Worker;
  // Instrument the actual owning Worker constructor only in this isolated fixture.
  class ObservedWorker extends NativeWorker {
    constructor(...args: ConstructorParameters<typeof Worker>) {
      super(...args); workers++;
      if (abortDuringCodec) abort.abort();
    }
    override terminate() { terminated++; super.terminate(); }
  }
  window.Worker = ObservedWorker;
  const started = performance.now();
  let ticks = 0;
  const heartbeat = setInterval(() => ticks++, 10);
  try {
    const blob = await checkpointArchiveToZip(response.body, { size, sha256 }, abort.signal);
    return { code: "ok", size: blob.size, type: blob.type, ms: performance.now() - started, workers, terminated, ticks };
  } catch (error) {
    if (!(error instanceof SourceDownloadError)) throw error;
    return { code: error.code, ms: performance.now() - started, workers, terminated, ticks };
  } finally {
    clearInterval(heartbeat);
    window.Worker = NativeWorker;
  }
}
Object.assign(window, { runCheckpointCodec: run });
