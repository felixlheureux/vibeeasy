import { z } from "zod";
import {
  AUTH_EMAIL_LIMIT,
  AUTH_NAME_LIMIT,
  AUTH_NEW_PASSWORD_MIN_LENGTH,
  AUTH_PASSWORD_LIMIT,
} from "../../shared/contracts/auth";

// Fixed v1 security/framing rules, not operator-tunable runtime policy.
export const INTERNAL_ACCOUNTS_PATH = "/api/internal/accounts/first-user";
export const SIGNATURE_LIFETIME_MS = 60_000;
export const CLAIM_LIFETIME_MS = 60_000;
export const INTERNAL_ACCOUNT_BODY_BYTES = 4096;
// Bound verification inputs even if application-owned D1 has corrupt credentials.
export const STORED_PASSWORD_HASH_BYTES = 512;
const projectId = z
  .string()
  .regex(/^prj_[0-7][0-9a-hjkmnp-tv-z]{25}$/)
  .refine((value) => {
    const alphabet = "0123456789abcdefghjkmnpqrstvwxyz";
    let bits = 0n;
    for (const char of value.slice(4))
      bits = (bits << 5n) | BigInt(alphabet.indexOf(char));
    const hex = bits.toString(16).padStart(32, "0");
    return hex[12] === "7" && /[89ab]/.test(hex[16] ?? "");
  });
const target = z.enum(["working", "live"]);
const origin = z.url().refine((v) => {
  const u = new URL(v);
  return u.origin === v && ["https:", "http:"].includes(u.protocol);
});
export const VerifierSchema = z.strictObject({
  version: z.literal(1),
  project_id: projectId,
  target,
  origin,
  public_key: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
});
export const FirstUserInputSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(AUTH_EMAIL_LIMIT)),
  name: z
    .string()
    .trim()
    .min(1)
    .max(AUTH_NAME_LIMIT)
    .regex(/^[^\p{Cc}]+$/u),
  password: z
    .string()
    .min(AUTH_NEW_PASSWORD_MIN_LENGTH)
    .max(AUTH_PASSWORD_LIMIT),
});
export const ResetPasswordInputSchema = z.strictObject({
  password: FirstUserInputSchema.shape.password,
  expected_version: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER - 1),
});
export const EnvelopeSchema = z.strictObject({
  version: z.literal(1),
  project_id: projectId,
  target,
  origin,
  operation: z.enum(["create", "status", "reset"]),
  issued_at: z.number().int().nonnegative(),
  expires_at: z.number().int().nonnegative(),
  nonce: z.uuid(),
  body: z.unknown(),
  signature: z.string().regex(/^[A-Za-z0-9_-]{86}$/),
});
export type Envelope = z.infer<typeof EnvelopeSchema>;
export function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
export function decodeBase64url(value: string): Uint8Array<ArrayBuffer> {
  const bytes = Uint8Array.from(
    atob(value.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  if (base64url(bytes) !== value) throw new Error("Noncanonical encoding.");
  return bytes;
}
// Fixed-order body projection uses exact input strings BEFORE normalization.
const RawCreateBodySchema = z.strictObject({
  email: z.string(),
  name: z.string(),
  password: z.string(),
});
export async function signingBytes(
  envelope: Omit<Envelope, "signature">,
): Promise<Uint8Array<ArrayBuffer>> {
  const encoder = new TextEncoder();
  const body =
    envelope.operation === "create"
      ? RawCreateBodySchema.parse(envelope.body)
      : envelope.operation === "reset"
        ? ResetPasswordInputSchema.parse(envelope.body)
        : z.strictObject({}).parse(envelope.body);
  const canonicalBody =
    "email" in body
      ? [body.email, body.name, body.password]
      : "password" in body
        ? [body.password, body.expected_version]
        : [];
  const digest = base64url(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(JSON.stringify(canonicalBody)),
      ),
    ),
  );
  return encoder.encode(
    JSON.stringify([
      "vibeeasy-internal-accounts-v1",
      envelope.project_id,
      envelope.target,
      envelope.origin,
      "POST",
      INTERNAL_ACCOUNTS_PATH,
      envelope.operation,
      envelope.issued_at,
      envelope.expires_at,
      envelope.nonce,
      digest,
    ]),
  );
}
export async function verifyEnvelope(
  envelope: Envelope,
  projection: unknown,
  url: URL,
  now: number,
): Promise<boolean> {
  const config = VerifierSchema.parse(projection);
  if (
    config.project_id !== envelope.project_id ||
    config.target !== envelope.target ||
    config.origin !== envelope.origin ||
    url.origin !== config.origin ||
    url.pathname !== INTERNAL_ACCOUNTS_PATH ||
    url.search ||
    envelope.issued_at > now ||
    envelope.expires_at <= now ||
    envelope.expires_at <= envelope.issued_at ||
    envelope.expires_at - envelope.issued_at > SIGNATURE_LIFETIME_MS
  )
    return false;
  const key = await crypto.subtle.importKey(
    "raw",
    decodeBase64url(config.public_key),
    "Ed25519",
    false,
    ["verify"],
  );
  return crypto.subtle.verify(
    "Ed25519",
    key,
    decodeBase64url(envelope.signature),
    await signingBytes(envelope),
  );
}
