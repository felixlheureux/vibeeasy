import { convertVerifiedSourceArchive } from "./convert.js";
import {
  conversionDiagnostic,
  SourceConversionFailure,
} from "./diagnostics.js";
import { type SourceArchiveMetadata, SourceDownloadError } from "./errors.js";

import type { ConversionResult } from "./protocol.js";

type Input = {
  attempt_id: string;
  bytes: Uint8Array<ArrayBuffer>;
  metadata: SourceArchiveMetadata;
};

// A dedicated Worker handles one private conversion. The caller terminates it
// on success, failure or abort, including while a synchronous codec is running.
self.onmessage = async (event: MessageEvent<Input>) => {
  try {
    const blob = await convertVerifiedSourceArchive(
      event.data.bytes,
      event.data.metadata,
    );
    self.postMessage({ blob } satisfies ConversionResult);
  } catch (error) {
    const result: ConversionResult =
      error instanceof SourceConversionFailure
        ? {
            diagnostic: conversionDiagnostic(
              error.phase,
              error.cause,
              event.data.attempt_id,
            ),
          }
        : error instanceof SourceDownloadError
          ? { code: error.code }
          : {
              diagnostic: conversionDiagnostic(
                "worker.convert",
                error,
                event.data.attempt_id,
              ),
            };
    self.postMessage(result);
  }
};
