import { createPrivateKey, createPublicKey } from "node:crypto";
import { validateAppAuthRootSecret } from "@vibeeasy/config";
import {
  formatProjectId,
  type ProjectAccountTarget,
  type ProjectInternalId,
  parseProjectId,
} from "@vibeeasy/contracts";
import { z } from "zod";

export const ACCOUNTS_PATH = "/api/internal/accounts/first-user";
const SIGNATURE_LIFETIME_MS = 60_000;
export const ACCOUNT_WIRE_BYTES = 4096;
export type AccountOperation = "status" | "create" | "reset";
export interface AccountAddress {
  projectId: ProjectInternalId;
  target: ProjectAccountTarget;
  origin: string;
}
const encode = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

// Independent HKDF domain: App session secrets never grant signing authority.
async function signingKey(root: string, address: AccountAddress) {
  if (parseProjectId(formatProjectId(address.projectId)) !== address.projectId)
    throw new Error("Invalid Project identity");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(validateAppAuthRootSecret(root)),
    "HKDF",
    false,
    ["deriveBits"],
  );
  const seed = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new TextEncoder().encode("vibeeasy-internal-accounts-signing-v1"),
      info: new TextEncoder().encode(`${address.target}\0${address.projectId}`),
    },
    key,
    256,
  );
  // RFC 8410 Ed25519 PrivateKeyInfo wraps the 32-byte seed. node:crypto derives
  // only the public verifier; Web Crypto imports a non-extractable signing key.
  const der = Buffer.concat([
    Buffer.from("302e020100300506032b657004220420", "hex"),
    Buffer.from(seed),
  ]);
  const publicKey = createPublicKey(
    createPrivateKey({ key: der, format: "der", type: "pkcs8" }),
  ).export({ format: "jwk" }).x;
  if (!publicKey) throw new Error("Missing public verifier");
  return {
    key: await crypto.subtle.importKey("pkcs8", der, "Ed25519", false, [
      "sign",
    ]),
    publicKey,
  };
}
export async function accountVerifier(
  root: string,
  address: AccountAddress,
): Promise<string> {
  const { publicKey } = await signingKey(root, address);
  return JSON.stringify({
    version: 1,
    project_id: formatProjectId(address.projectId),
    target: address.target,
    origin: address.origin,
    public_key: publicKey,
  });
}
export async function accountRequest(
  root: string,
  address: AccountAddress,
  operation: AccountOperation,
  body: Record<string, unknown>,
): Promise<Request> {
  const now = Date.now();
  const envelope = {
    version: 1,
    project_id: formatProjectId(address.projectId),
    target: address.target,
    origin: address.origin,
    operation,
    issued_at: now,
    expires_at: now + SIGNATURE_LIFETIME_MS,
    nonce: crypto.randomUUID(),
    body,
  };
  const canonicalBody =
    operation === "create"
      ? [body.email, body.name, body.password]
      : operation === "reset"
        ? [body.password, body.expected_version]
        : [];
  const digest = encode(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(canonicalBody)),
      ),
    ),
  );
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      "vibeeasy-internal-accounts-v1",
      envelope.project_id,
      address.target,
      address.origin,
      "POST",
      ACCOUNTS_PATH,
      operation,
      now,
      envelope.expires_at,
      envelope.nonce,
      digest,
    ]),
  );
  const { key } = await signingKey(root, address);
  const signature = encode(
    new Uint8Array(await crypto.subtle.sign("Ed25519", key, bytes)),
  );
  const encoded = JSON.stringify({ ...envelope, signature });
  if (new TextEncoder().encode(encoded).byteLength > ACCOUNT_WIRE_BYTES)
    throw new Error("Account envelope too large");
  return new Request(new URL(ACCOUNTS_PATH, address.origin), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
    body: encoded,
    redirect: "manual",
  });
}
const recovery = z.strictObject({
  state: z.enum(["ready", "unknown"]),
  version: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .optional(),
});
export const AppAccountReplySchema = z.union([
  z.strictObject({
    state: z.enum(["available", "unavailable", "unknown", "conflict"]),
    recovery: recovery.optional(),
  }),
  z.strictObject({
    state: z.literal("created"),
    user: z.strictObject({ id: z.uuid(), email: z.email().max(254) }),
    recovery: recovery.optional(),
  }),
  z.strictObject({
    state: z.literal("reset"),
    version: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }),
]);
export type AppAccountReply = z.infer<typeof AppAccountReplySchema>;

export async function workingAccountRuntimeIdentity(
  secret: string,
  origin: string,
  verifier: string,
): Promise<string> {
  return Buffer.from(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`working-v2\0${origin}\0${secret}\0${verifier}`),
    ),
  ).toString("hex");
}
