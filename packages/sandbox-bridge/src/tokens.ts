// Utility functions for Base64URL encoding/decoding
function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(str: string): Uint8Array | null {
  try {
    let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4 !== 0) {
      base64 += "=";
    }
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Creates a self-routing, cryptographically signed preview token.
 * Token structure: base64url(previewId).nonce.base64url(hmac)
 */
export async function createPreviewToken(previewId: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const idBytes = enc.encode(previewId);
  const b64Id = base64UrlEncode(idBytes);

  // Generate 8-byte random nonce (16 hex chars)
  const nonceBytes = new Uint8Array(8);
  crypto.getRandomValues(nonceBytes);
  const nonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const payload = enc.encode(`${previewId}:${nonce}`);
  const key = await getHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign("HMAC", key, payload);
  const b64Sig = base64UrlEncode(new Uint8Array(sigBuffer));

  return `${b64Id}.${nonce}.${b64Sig}`;
}

/**
 * Verifies a self-routing token's HMAC signature and recovers the target previewId.
 * Returns null if the signature is invalid or tampered with.
 */
export async function verifyAndExtractPreviewId(token: string, secret: string): Promise<string | null> {
  if (!token || !secret) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [b64Id, nonce, b64Sig] = parts;
  const idBytes = base64UrlDecode(b64Id);
  if (!idBytes) return null;

  const previewId = new TextDecoder().decode(idBytes);
  const sigBytes = base64UrlDecode(b64Sig);
  if (!sigBytes) return null;

  const enc = new TextEncoder();
  const payload = enc.encode(`${previewId}:${nonce}`);
  const key = await getHmacKey(secret);
  const expectedSigBuffer = await crypto.subtle.sign("HMAC", key, payload);
  const expectedSigBytes = new Uint8Array(expectedSigBuffer);

  // Reject unexpected lengths upfront before timingSafeEqual
  if (sigBytes.length !== expectedSigBytes.length) {
    return null;
  }

  const isValid = crypto.subtle.timingSafeEqual(sigBytes, expectedSigBytes);
  if (!isValid) return null;

  return previewId;
}
