// Utility functions for Base64URL encoding/decoding
function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b !== undefined) {
      binary += String.fromCharCode(b);
    }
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
    ["sign", "verify"],
  );
}

/**
 * Creates a self-routing, cryptographically signed, expiring workspace access token.
 * Token structure: v1.base64url(workspaceId).expiresAt.nonce.base64url(hmac)
 */
export async function createWorkspaceToken(
  workspaceId: string,
  secret: string,
  ttlSeconds: number = 86400, // default 24h expiration
): Promise<string> {
  if (!workspaceId || !secret) {
    throw new Error("workspaceId and secret are required to sign tokens");
  }

  const enc = new TextEncoder();
  const idBytes = enc.encode(workspaceId);
  const b64Id = base64UrlEncode(idBytes);

  const expiresAt = String(Date.now() + ttlSeconds * 1000);

  // Generate 8-byte random nonce (16 hex chars)
  const nonceBytes = new Uint8Array(8);
  crypto.getRandomValues(nonceBytes);
  const nonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const payload = enc.encode(`v1:${workspaceId}:${expiresAt}:${nonce}`);
  const key = await getHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign("HMAC", key, payload);
  const b64Sig = base64UrlEncode(new Uint8Array(sigBuffer));

  return `v1.${b64Id}.${expiresAt}.${nonce}.${b64Sig}`;
}

/**
 * Verifies a self-routing token's HMAC signature and expiration, recovering the target workspaceId.
 * Returns null if the signature is invalid, expired, or tampered with.
 */
export async function verifyAndExtractWorkspaceId(
  token: string,
  secret: string,
): Promise<string | null> {
  if (!token || !secret) return null;

  const parts = token.split(".");
  if (parts.length !== 5) return null;

  const [version, b64Id, expiresAt, nonce, b64Sig] = parts;
  if (version !== "v1" || !b64Id || !expiresAt || !nonce || !b64Sig)
    return null;

  // Check expiration
  const exp = parseInt(expiresAt, 10);
  if (Number.isNaN(exp) || exp <= Date.now()) {
    return null; // Expired or malformed timestamp
  }

  const idBytes = base64UrlDecode(b64Id);
  if (!idBytes) return null;

  const workspaceId = new TextDecoder().decode(idBytes);
  const sigBytes = base64UrlDecode(b64Sig);
  if (!sigBytes) return null;

  const enc = new TextEncoder();
  const payload = enc.encode(`v1:${workspaceId}:${expiresAt}:${nonce}`);
  const key = await getHmacKey(secret);
  const isValid = await crypto.subtle.verify(
    "HMAC",
    key,
    new Uint8Array(sigBytes),
    payload,
  );
  if (!isValid) return null;

  return workspaceId;
}

export function createPreviewUrlIssuer(options: {
  sandboxAccessSecret?: string;
  sandboxHostname?: string;
}) {
  return {
    async issuePreviewUrl(projectId: string): Promise<string> {
      if (!options.sandboxAccessSecret) {
        throw new Error("SANDBOX_ACCESS_SECRET is not configured");
      }
      if (!options.sandboxHostname) {
        throw new Error("SANDBOX_HOSTNAME is not configured");
      }
      const token = await createWorkspaceToken(
        projectId,
        options.sandboxAccessSecret,
      );
      return `https://${options.sandboxHostname}/s/${token}/`;
    },
  };
}
