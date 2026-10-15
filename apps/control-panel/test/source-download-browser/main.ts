import { createBrowserDefectReporter } from "../../src/lib/errors/sentry.js";
import { SourceConversionFailure } from "../../src/features/projects/source-download/diagnostics.js";
import { checkpointArchiveToZip } from "../../src/features/projects/source-download/archive.js";
import { SourceDownloadError } from "../../src/features/projects/source-download/errors.js";

export async function run(url: string, sha256: string, abortDuringCodec = false, faultDuringCodec = false) {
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
      super(args[0], { ...args[1], ...(faultDuringCodec ? { name: "owned-codec-fault" } : {}) }); workers++;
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
    let diagnostic: unknown;
    const events: unknown[] = [];
    if (error instanceof SourceConversionFailure) {
      diagnostic = error.diagnostic;
      const reporter = createBrowserDefectReporter({ dsn: "https://public@o1.ingest.sentry.io/3", release: "a".repeat(40), environment: "test" }, location.origin, () => ({ send: async envelope => { events.push(envelope); return { statusCode: 200 }; }, flush: async () => true }));
      reporter.report(error.reportable, { boundary: "mutation" });
      await reporter.flush(2000);
    }
    return { code: error.code, diagnostic, events, ms: performance.now() - started, workers, terminated, ticks };
  } finally {
    clearInterval(heartbeat);
    window.Worker = NativeWorker;
  }
}
Object.assign(window, { runCheckpointCodec: run });
