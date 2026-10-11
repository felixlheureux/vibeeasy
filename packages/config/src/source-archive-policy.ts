/** Browser-safe product allocations; shared by archive transport and conversion. */
export const sourceArchivePolicy = Object.freeze({
  maxSourceArchiveBytes: 16 * 1024 * 1024,
  maxExpandedSourceArchiveBytes: 32 * 1024 * 1024,
  maxSourceArchiveEntryBytes: 8 * 1024 * 1024,
  maxSourceArchiveEntries: 4096,
  maxSourceArchivePathBytes: 4096,
});
