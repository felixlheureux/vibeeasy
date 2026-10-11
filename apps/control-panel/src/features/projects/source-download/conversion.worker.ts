import { convertVerifiedSourceArchive } from "./convert.js";
import {
  type SourceArchiveMetadata,
  SourceDownloadError,
  type SourceDownloadErrorCode,
} from "./errors.js";

type Input = {
  bytes: Uint8Array<ArrayBuffer>;
  metadata: SourceArchiveMetadata;
};
export type ConversionResult =
  | { blob: Blob }
  | { code: SourceDownloadErrorCode };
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
    self.postMessage({
      code:
        error instanceof SourceDownloadError ? error.code : "invalid_archive",
    } satisfies ConversionResult);
  }
};
