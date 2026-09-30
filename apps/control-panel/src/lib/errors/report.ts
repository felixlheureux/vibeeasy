export type UnexpectedErrorContext = { boundary: "app" | "route" };

// One allowlisted reporting seam. Task 112 may attach private telemetry here.
export function reportUnexpectedError(
  _error: unknown,
  _context: UnexpectedErrorContext,
): void {
  // Deliberately empty until capture/privacy policy is installed.
}
