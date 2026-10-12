import {
  type BetaAdmission,
  getAdmissionStatus,
} from "@vibeeasy/db";
import type { AdmissionRecordView } from "./types.js";

/**
 * Redacts secrets, passwords, connection URIs, and cryptographic hashes from output.
 */
export function redactOutputString(raw: string): string {
  if (typeof raw !== "string") return "";
  let redacted = raw;

  // Database / URL credentials: postgres://user:password@host/db -> postgres://[REDACTED]@host/db
  redacted = redacted.replace(
    /([a-zA-Z0-9+.-]+:\/\/)[^@/\s]+@/g,
    "$1[REDACTED_CREDENTIALS]@",
  );

  // Bearer / Basic tokens
  redacted = redacted.replace(
    /bearer\s+[a-zA-Z0-9_.-]+/gi,
    "Bearer [REDACTED]",
  );
  redacted = redacted.replace(/basic\s+[a-zA-Z0-9+/=]+/gi, "Basic [REDACTED]");

  // JWTs
  redacted = redacted.replace(
    /\beyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\b/g,
    "[REDACTED_JWT]",
  );

  // GitHub tokens
  redacted = redacted.replace(
    /\b(?:gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9]{20,})\b/g,
    "[REDACTED_TOKEN]",
  );

  // General password / secret assignments (avoid redacting non-secret UI labels)
  redacted = redacted.replace(
    /(?:password|secret|token|api_key|apikey|private_key|client_secret)\s*[:=]\s*['"]?(?!(?:configured|enabled|disabled|none|\(none\)|true|false)\b)[^\s,'"]+['"]?/gi,
    (match) => {
      const parts = match.split(/[:=]/);
      return `${parts[0]}=[REDACTED]`;
    },
  );

  // 64-character SHA-256 verifier hex hashes (never print stored hashes)
  redacted = redacted.replace(/\b[0-9a-fA-F]{64}\b/g, "[REDACTED_VERIFIER_HASH]");

  return redacted;
}

/**
 * Projects a BetaAdmission row into a safe, bounded audit view.
 * Token verifier hash and internal database IDs/details are strictly omitted.
 */
export function formatAdmissionView(
  admission: BetaAdmission,
  options?: { rawToken?: string; alreadyRevoked?: boolean },
): AdmissionRecordView {
  const status = getAdmissionStatus(admission);
  const view: AdmissionRecordView = {
    id: admission.id,
    status,
    email: admission.email,
    has_token: Boolean(admission.tokenHash),
    claimed_by_user_id: admission.claimedByUserId,
    expires_at: admission.expiresAt ? admission.expiresAt.toISOString() : null,
    consumed_at: admission.consumedAt ? admission.consumedAt.toISOString() : null,
    revoked_at: admission.revokedAt ? admission.revokedAt.toISOString() : null,
    note: admission.note,
    created_at: admission.createdAt.toISOString(),
  };

  if (options?.rawToken) {
    view.raw_token = options.rawToken;
  }
  if (options?.alreadyRevoked) {
    view.already_revoked = true;
  }

  return view;
}

export function renderAdmissionPlain(
  view: AdmissionRecordView,
  action: "issue" | "inspect" | "revoke",
): string {
  const lines: string[] = [];

  if (action === "issue") {
    lines.push("🎟️  Beta Admission Issued");
    lines.push(`ID:          ${view.id}`);
    lines.push(`Status:      ${view.status}`);
    lines.push(`Email:       ${view.email ?? "(none)"}`);
    lines.push(`Token:       ${view.has_token ? "enabled" : "none"}`);
    if (view.raw_token) {
      lines.push(`Raw Token:   ${view.raw_token}`);
      if (view.invite_url) lines.push(`Invite URL:  ${view.invite_url}`);
      lines.push("");
      lines.push("⚠️  Save the raw token now. It will not be shown again and cannot be recovered.");
    }
    lines.push(`Expires At:  ${view.expires_at ?? "(never)"}`);
    if (view.note) {
      lines.push(`Note:        ${view.note}`);
    }
  } else if (action === "revoke") {
    if (view.already_revoked) {
      lines.push("ℹ️  Beta Admission Already Revoked");
    } else {
      lines.push("🚫 Beta Admission Revoked");
    }
    lines.push(`ID:          ${view.id}`);
    lines.push(`Status:      ${view.status}`);
    lines.push(`Revoked At:  ${view.revoked_at ?? "now"}`);
    if (view.email) {
      lines.push(`Email:       ${view.email}`);
    }
  } else {
    // inspect
    lines.push("🔍 Beta Admission Details");
    lines.push(`ID:          ${view.id}`);
    lines.push(`Status:      ${view.status}`);
    lines.push(`Email:       ${view.email ?? "(none)"}`);
    lines.push(`Token:       ${view.has_token ? "configured (hash hidden)" : "none"}`);
    lines.push(`Claimed By:  ${view.claimed_by_user_id ?? "(unclaimed)"}`);
    lines.push(`Expires At:  ${view.expires_at ?? "(never)"}`);
    lines.push(`Consumed At: ${view.consumed_at ?? "(not consumed)"}`);
    lines.push(`Revoked At:  ${view.revoked_at ?? "(not revoked)"}`);
    if (view.note) {
      lines.push(`Note:        ${view.note}`);
    }
    lines.push(`Created At:  ${view.created_at}`);
  }

  return redactOutputString(lines.join("\n"));
}

export function renderAdmissionJson(data: unknown): string {
  const jsonStr = JSON.stringify(data, null, 2);
  return redactOutputString(jsonStr);
}

export function getHelpText(): string {
  return `
VibeEasy Closed-Beta Admission Maintainer CLI

Safely manage and audit closed-beta admission without exposing secrets,
connecting to the wrong environment, or bypassing Task-55 business invariants.

Usage:
  corepack pnpm admission <command> --env <name> [options]

Commands:
  issue               Issue a new closed-beta admission (token- or email-based)
  inspect <id|email>  Inspect admission status and metadata for an identifier
  revoke <id>         Revoke an existing admission by ID
  help                Show this help message

Required Target Environment:
  --env <name>        Explicit environment: local, development, test, production
                      (Mandatory for all commands. Never inferred or defaulted.)

Production Safety Guard:
  --confirm-production
                      Explicit opt-in required whenever mutating production (issue/revoke).
                      Prevents automated or accidental production mutation.

Issue Options:
  --email <email>     Target user email address
  --token <token>     Custom high-entropy token (minimum 32 characters)
  --generate-token    Explicitly generate a 256-bit random admission token
  --note <text>       Operator note / cohort tag
  --expires-in <dur>  Validity duration: e.g. 7d, 30d, 24h
  --expires-at <iso>  Exact ISO-8601 expiration timestamp
  --force             Issue admission even if an active admission already exists

Inspect Options:
  --id <uuid>         Lookup by admission UUID
  --email <email>     Lookup by email address
  --token <raw>       Lookup by raw admission token
  --user-id <id>      Lookup by claimed user ID

General Options:
  --json              Render bounded machine-readable JSON output
  -h, --help          Show help

Examples:
  # Issue token-based admission in development
  corepack pnpm admission issue --env development --generate-token --note "Cohort 1 invite"

  # Issue email-bound admission in local environment
  corepack pnpm admission issue --env local --email dev@example.com

  # Inspect admission by email or UUID
  corepack pnpm admission inspect user@example.com --env development
  corepack pnpm admission inspect 0192458a-... --env development --json

  # Revoke an admission in development
  corepack pnpm admission revoke 0192458a-... --env development

  # Mutating production requires explicit confirmation
  corepack pnpm admission issue --env production --email vip@example.com --confirm-production
`.trim();
}
