import { sourceArchivePolicy as limits } from "@vibeeasy/config/browser";

export const sourceDownloadMessages = {
  integrity:
    "The saved source archive failed verification. Try downloading again.",
  limit: "This checkpoint exceeds the source download size or file limit.",
  unsafe_archive:
    "This checkpoint contains paths or links that cannot be safely exported.",
  unsupported_archive:
    "This checkpoint contains an archive feature that cannot be faithfully exported.",
  invalid_archive: "The saved source archive could not be read.",
  cancelled: "Source download cancelled.",
  unavailable: "Source conversion is unavailable in this browser.",
} as const;
export type SourceDownloadErrorCode = keyof typeof sourceDownloadMessages;
export class SourceDownloadError extends Error {
  constructor(
    readonly code: SourceDownloadErrorCode,
    options?: ErrorOptions,
  ) {
    super(sourceDownloadMessages[code], options);
    this.name = "SourceDownloadError";
  }
}
export function fail(code: SourceDownloadErrorCode): never {
  throw new SourceDownloadError(code);
}
export type SourceArchiveMetadata = { size: number; sha256: string };

export function validateArchiveMetadata(metadata: SourceArchiveMetadata) {
  if (
    !Number.isSafeInteger(metadata.size) ||
    metadata.size < 1 ||
    !/^[a-f0-9]{64}$/.test(metadata.sha256)
  )
    fail("integrity");
  if (metadata.size > limits.maxSourceArchiveBytes) fail("limit");
}
