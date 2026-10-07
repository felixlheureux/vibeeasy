// Security invariant, not an operator-tunable allocation. Entropy must be
// supplied by secure generation; a byte-length check cannot measure it.
const MIN_APP_AUTH_ROOT_SECRET_BYTES = 32;

export function validateAppAuthRootSecret(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    new TextEncoder().encode(value).byteLength < MIN_APP_AUTH_ROOT_SECRET_BYTES
  ) {
    throw new Error(
      "CONFIGURATION: VIBEEASY_APP_AUTH_ROOT_SECRET requires at least 32 UTF-8 bytes of high-entropy secret material",
    );
  }
  // Preserve exact IKM bytes, including intentional surrounding whitespace.
  return value;
}
