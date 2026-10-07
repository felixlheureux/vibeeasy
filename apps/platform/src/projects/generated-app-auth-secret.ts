import { validateAppAuthRootSecret } from "@vibeeasy/config";
import {
  formatProjectId,
  type ProjectInternalId,
  parseProjectId,
} from "@vibeeasy/contracts";

const APP_AUTH_SALT = "vibeeasy-app-auth-v1";
const APP_AUTH_SECRET_BITS = 256;

// One internal owner for both runtime targets. No persistence, environment
// access, logging, cache or customer runtime injection occurs here.
export async function deriveGeneratedAppAuthSecret(
  rootSecret: string,
  projectId: ProjectInternalId,
  target: "working" | "live",
): Promise<string> {
  const root = validateAppAuthRootSecret(rootSecret);
  if (parseProjectId(formatProjectId(projectId)) !== projectId) {
    throw new Error("Invalid canonical internal Project identity");
  }
  if (target !== "working" && target !== "live") {
    throw new Error("Invalid generated App auth target");
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(root),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: encoder.encode(APP_AUTH_SALT),
      info: encoder.encode(`${target}\0${projectId}`),
    },
    key,
    APP_AUTH_SECRET_BITS,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
