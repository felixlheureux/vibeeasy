import { VibeEasyError } from "../errors.js";

/** Private cancellation identity; public source-unavailable compatibility is unchanged. */
export class SourceArchiveCancelled extends VibeEasyError<"source.unavailable"> {
  constructor() {
    super("source.unavailable", {
      cause: new Error("source_archive_cancelled"),
      diagnostic: { phase: "source.archive_cancelled" },
    });
  }
}
