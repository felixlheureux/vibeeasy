import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  type PreviewHostPrefix,
} from "@vibeeasy/contracts";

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

export interface PreviewTokenClaims {
  projectId: string;
  purpose: string;
  expiresAt: number;
}

/**
 * Creates a project-scoped, purpose-scoped, cryptographically signed, expiring preview token.
 * Token structure: v2.base64url(projectId).base64url(purpose).expiresAt.nonce.base64url(hmac)
 */
export async function createPreviewToken(
  projectId: string,
  secret: string,
  options?: {
    ttlSeconds?: number;
    purpose?: string;
  },
): Promise<string> {
  const ttlSeconds =
    options?.ttlSeconds ?? DEFAULT_RUNTIME_CONFIG.preview.tokenTtlMs / 1000;
  const purpose = options?.purpose ?? "preview";

  if (!projectId || !secret) {
    throw new Error("projectId and secret are required to sign tokens");
  }

  const enc = new TextEncoder();
  const idBytes = enc.encode(projectId);
  const b64Id = base64UrlEncode(idBytes);

  const purposeBytes = enc.encode(purpose);
  const b64Purpose = base64UrlEncode(purposeBytes);

  const expiresAt = String(Date.now() + ttlSeconds * 1000);

  // Generate 8-byte random nonce (16 hex chars)
  const nonceBytes = new Uint8Array(8);
  crypto.getRandomValues(nonceBytes);
  const nonce = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const payload = enc.encode(
    `v2:${projectId}:${purpose}:${expiresAt}:${nonce}`,
  );
  const key = await getHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign("HMAC", key, payload);
  const b64Sig = base64UrlEncode(new Uint8Array(sigBuffer));

  return `v2.${b64Id}.${b64Purpose}.${expiresAt}.${nonce}.${b64Sig}`;
}

/**
 * Verifies a preview token's HMAC signature, expiration, project identity, and purpose.
 * Uses Web Crypto constant-time verification.
 * Returns null if the signature is invalid, expired, tampered with, or mismatched.
 */
export async function verifyPreviewToken(
  token: string,
  secret: string,
  options?: {
    expectedProjectId?: string;
    expectedPurpose?: string;
  },
): Promise<PreviewTokenClaims | null> {
  if (!token || !secret) return null;

  const parts = token.split(".");
  const version = parts[0];

  let projectId: string;
  let purpose: string;
  let expiresAt: string;
  let nonce: string;
  let b64Sig: string;
  let payloadString: string;

  if (version === "v2" && parts.length === 6) {
    const [, b64Id, b64Purpose, exp, n, sig] = parts;
    if (!b64Id || !b64Purpose || !exp || !n || !sig) return null;

    const idBytes = base64UrlDecode(b64Id);
    if (!idBytes) return null;
    projectId = new TextDecoder().decode(idBytes);

    const purposeBytes = base64UrlDecode(b64Purpose);
    if (!purposeBytes) return null;
    purpose = new TextDecoder().decode(purposeBytes);

    expiresAt = exp;
    nonce = n;
    b64Sig = sig;
    payloadString = `v2:${projectId}:${purpose}:${expiresAt}:${nonce}`;
  } else {
    return null;
  }

  // Check expiration
  const expNum = parseInt(expiresAt, 10);
  if (Number.isNaN(expNum) || expNum <= Date.now()) {
    return null; // Expired or malformed timestamp
  }

  // Check expected project ID if provided
  if (options?.expectedProjectId && projectId !== options.expectedProjectId) {
    return null;
  }

  // Check expected purpose if provided
  const expectedPurpose = options?.expectedPurpose ?? "preview";
  if (expectedPurpose && purpose !== expectedPurpose) {
    return null;
  }

  const sigBytes = base64UrlDecode(b64Sig);
  if (!sigBytes) return null;

  const enc = new TextEncoder();
  const payload = enc.encode(payloadString);
  const key = await getHmacKey(secret);
  const isValid = await crypto.subtle.verify(
    "HMAC",
    key,
    new Uint8Array(sigBytes),
    payload,
  );
  if (!isValid) return null;

  return {
    projectId,
    purpose,
    expiresAt: expNum,
  };
}

export function createPreviewUrlIssuer(options: {
  sandboxAccessSecret: string;
  previewBaseHost: string;
  previewHostPrefix?: PreviewHostPrefix;
  timing?: RuntimeConfig["preview"];
}) {
  return {
    async issuePreviewUrl(projectId: string): Promise<string> {
      if (!options.sandboxAccessSecret) {
        throw new Error("SANDBOX_ACCESS_SECRET is not configured");
      }
      const publicProjectId = formatProjectId(projectId);
      const host = buildPreviewHost(
        publicProjectId,
        options.previewBaseHost,
        options.previewHostPrefix,
      );
      const token = await createPreviewToken(
        publicProjectId,
        options.sandboxAccessSecret,
        {
          purpose: "preview",
          ttlSeconds:
            (options.timing ?? DEFAULT_RUNTIME_CONFIG.preview).tokenTtlMs /
            1000,
        },
      );
      return `https://${host}/s/${token}`;
    },
  };
}

/** Private browser access observation uses the same verifier as preview ingress. */
export function createPreviewAccessVerifier(secret: string) {
  return async (token: string, projectPublicId: string): Promise<boolean> => {
    if (!secret) throw new Error("SANDBOX_ACCESS_SECRET is not configured");
    return (
      (await verifyPreviewToken(token, secret, {
        expectedProjectId: projectPublicId,
        expectedPurpose: "preview",
      })) !== null
    );
  };
}
