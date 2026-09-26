import { newUuidV7 } from "@vibeeasy/contracts";
import { and, desc, eq, gt, isNull, or } from "drizzle-orm";
import type { Database } from "./client.js";
import { VibeEasyDbError } from "./errors.js";
import * as schema from "./schema/index.js";

export interface BetaAdmission {
  readonly id: string;
  readonly email: string | null;
  readonly tokenHash: string | null;
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
  readonly consumedAt: Date | null;
  readonly claimedByUserId: string | null;
  readonly note: string | null;
  readonly metadata: unknown;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CreateAdmissionInput {
  readonly email?: string;
  readonly expiresAt?: Date;
  readonly note?: string;
  readonly metadata?: Record<string, unknown>;
  readonly token?: string;
  readonly generateToken?: boolean;
}

export interface CreatedAdmissionResult {
  readonly admission: BetaAdmission;
  readonly rawToken?: string | undefined;
}

export interface VerifyAdmissionInput {
  readonly token?: string;
  readonly email?: string;
  readonly userId?: string;
}

export interface ConsumeAdmissionInput {
  readonly admissionId: string;
  readonly userId: string;
}

/**
 * Computes a standard SHA-256 non-reversible verifier (hex) for high-entropy tokens.
 */
export async function hashAdmissionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Generates a cryptographically random high-entropy admission token (256 bits).
 */
export function generateRawAdmissionToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  // Base64url encoding without padding
  const base64 = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `vbe_beta_${base64}`;
}

function normalizeEmail(email?: string): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function mapRow(row: typeof schema.betaAdmissions.$inferSelect): BetaAdmission {
  return {
    id: row.id,
    email: row.email,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    consumedAt: row.consumedAt,
    claimedByUserId: row.claimedByUserId,
    note: row.note,
    metadata: row.metadata,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Creates a durable closed-beta admission.
 * High-entropy token is generated if requested or if no email is supplied.
 * The raw token is returned once and NEVER stored in the database.
 */
export async function createBetaAdmission(
  db: Database,
  input: CreateAdmissionInput,
): Promise<CreatedAdmissionResult> {
  const email = normalizeEmail(input.email);
  let rawToken: string | undefined;
  let tokenHash: string | null = null;

  if (input.token) {
    if (input.token.trim().length < 32) {
      throw new VibeEasyDbError("request.validation_failed", {
        message:
          "Supplied admission token must have high entropy (minimum 32 characters)",
      });
    }
    rawToken = input.token.trim();
    tokenHash = await hashAdmissionToken(rawToken);
  } else if (
    input.generateToken !== false &&
    (!email || input.generateToken === true)
  ) {
    rawToken = generateRawAdmissionToken();
    tokenHash = await hashAdmissionToken(rawToken);
  }

  if (!email && !tokenHash) {
    throw new VibeEasyDbError("request.validation_failed", {
      message: "An admission must have at least an email or a token",
    });
  }

  const id = newUuidV7();
  const [row] = await db
    .insert(schema.betaAdmissions)
    .values({
      id,
      email,
      tokenHash,
      expiresAt: input.expiresAt ?? null,
      note: input.note?.trim() ?? null,
      metadata: input.metadata ?? null,
    })
    .returning();

  if (!row) {
    throw new VibeEasyDbError("internal.unexpected", {
      message: "Failed to persist beta admission",
    });
  }

  return {
    admission: mapRow(row),
    rawToken,
  };
}

/**
 * Verifies that an admission exists and is active (not expired, not revoked, and not consumed by another user).
 */
export async function verifyBetaAdmission(
  db: Database,
  input: VerifyAdmissionInput,
): Promise<BetaAdmission> {
  const token = input.token?.trim();
  const email = normalizeEmail(input.email);
  const userId = input.userId?.trim();

  let row: typeof schema.betaAdmissions.$inferSelect | undefined;

  if (token) {
    const hash = await hashAdmissionToken(token);
    const [found] = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.tokenHash, hash))
      .limit(1);
    row = found;
  } else if (email) {
    const rows = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.email, email))
      .orderBy(desc(schema.betaAdmissions.createdAt));

    // Prefer unconsumed row or row claimed by this user
    row =
      rows.find(
        (r) =>
          r.consumedAt === null || (userId && r.claimedByUserId === userId),
      ) ?? rows[0];
  } else {
    throw new VibeEasyDbError("request.validation_failed", {
      message: "Admission token or email is required for verification",
    });
  }

  if (!row) {
    throw new VibeEasyDbError("admission.not_found");
  }

  if (row.revokedAt !== null) {
    throw new VibeEasyDbError("admission.revoked");
  }

  if (row.expiresAt !== null && row.expiresAt <= new Date()) {
    throw new VibeEasyDbError("admission.expired");
  }

  if (row.email && email && row.email.toLowerCase() !== email) {
    throw new VibeEasyDbError("admission.not_found");
  }

  if (row.consumedAt !== null) {
    if (userId && row.claimedByUserId === userId) {
      // Idempotent retry by the same user who claimed this admission
      return mapRow(row);
    }
    throw new VibeEasyDbError("admission.already_consumed");
  }

  return mapRow(row);
}

/**
 * Atomically consumes a beta admission for a user.
 * PostgreSQL guarantees race-free consumption under concurrency.
 */
export async function consumeBetaAdmission(
  db: Database,
  input: ConsumeAdmissionInput,
): Promise<BetaAdmission> {
  const userId = input.userId?.trim();
  const admissionId = input.admissionId?.trim();

  if (!userId || !admissionId) {
    throw new VibeEasyDbError("request.validation_failed", {
      message: "Valid userId and admissionId are required to consume admission",
    });
  }

  const now = new Date();

  // Atomic conditional update in PostgreSQL
  const [consumed] = await db
    .update(schema.betaAdmissions)
    .set({
      consumedAt: now,
      claimedByUserId: userId,
      updatedAt: now,
    })
    .where(
      and(
        eq(schema.betaAdmissions.id, admissionId),
        isNull(schema.betaAdmissions.revokedAt),
        or(
          isNull(schema.betaAdmissions.expiresAt),
          gt(schema.betaAdmissions.expiresAt, now),
        ),
        or(
          isNull(schema.betaAdmissions.consumedAt),
          eq(schema.betaAdmissions.claimedByUserId, userId),
        ),
      ),
    )
    .returning();

  if (consumed) {
    return mapRow(consumed);
  }

  // Determine exact failure cause for precise canonical error
  const [existing] = await db
    .select()
    .from(schema.betaAdmissions)
    .where(eq(schema.betaAdmissions.id, admissionId))
    .limit(1);

  if (!existing) {
    throw new VibeEasyDbError("admission.not_found");
  }
  if (existing.revokedAt !== null) {
    throw new VibeEasyDbError("admission.revoked");
  }
  if (existing.expiresAt !== null && existing.expiresAt <= now) {
    throw new VibeEasyDbError("admission.expired");
  }
  if (existing.consumedAt !== null && existing.claimedByUserId !== userId) {
    throw new VibeEasyDbError("admission.already_consumed");
  }

  throw new VibeEasyDbError("admission.not_found");
}

export interface GetAdmissionInput {
  readonly id?: string;
  readonly email?: string;
  readonly token?: string;
  readonly userId?: string;
}

export type BetaAdmissionStatus = "active" | "consumed" | "expired" | "revoked";

/**
 * Derives current status of an admission without exposing internal representation.
 */
export function getAdmissionStatus(
  admission: BetaAdmission,
  now = new Date(),
): BetaAdmissionStatus {
  if (admission.revokedAt !== null) {
    return "revoked";
  }
  if (admission.expiresAt !== null && admission.expiresAt <= now) {
    return "expired";
  }
  if (admission.consumedAt !== null) {
    return "consumed";
  }
  return "active";
}

/**
 * Retrieves a beta admission by id, email, token, or userId without applying
 * sign-in gating assertions (useful for operator inspection and status checks).
 */
export async function getBetaAdmission(
  db: Database,
  input: GetAdmissionInput,
): Promise<BetaAdmission | null> {
  const id = input.id?.trim();
  const email = normalizeEmail(input.email);
  const token = input.token?.trim();
  const userId = input.userId?.trim();

  let row: typeof schema.betaAdmissions.$inferSelect | undefined;

  if (id) {
    const [found] = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.id, id))
      .limit(1);
    row = found;
  } else if (token) {
    const hash = await hashAdmissionToken(token);
    const [found] = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.tokenHash, hash))
      .limit(1);
    row = found;
  } else if (email) {
    const rows = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.email, email))
      .orderBy(desc(schema.betaAdmissions.createdAt));
    row = rows[0];
  } else if (userId) {
    const rows = await db
      .select()
      .from(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.claimedByUserId, userId))
      .orderBy(desc(schema.betaAdmissions.updatedAt));
    row = rows[0];
  } else {
    throw new VibeEasyDbError("request.validation_failed", {
      message: "An identifier (id, email, token, or userId) is required",
    });
  }

  return row ? mapRow(row) : null;
}

/**
 * Finds any active (non-revoked, non-expired) admission for an email.
 */
export async function findActiveAdmissionByEmail(
  db: Database,
  email: string,
): Promise<BetaAdmission | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const rows = await db
    .select()
    .from(schema.betaAdmissions)
    .where(eq(schema.betaAdmissions.email, normalized))
    .orderBy(desc(schema.betaAdmissions.createdAt));

  const now = new Date();
  for (const row of rows) {
    if (
      row.revokedAt === null &&
      (row.expiresAt === null || row.expiresAt > now)
    ) {
      return mapRow(row);
    }
  }
  return null;
}

/**
 * Revokes a beta admission and returns the revoked admission record.
 */
export async function revokeBetaAdmission(
  db: Database,
  admissionId: string,
): Promise<BetaAdmission> {
  const id = admissionId?.trim();
  if (!id) {
    throw new VibeEasyDbError("request.validation_failed");
  }
  const now = new Date();
  const [revoked] = await db
    .update(schema.betaAdmissions)
    .set({
      revokedAt: now,
      updatedAt: now,
    })
    .where(eq(schema.betaAdmissions.id, id))
    .returning();

  if (revoked) {
    return mapRow(revoked);
  }

  const [existing] = await db
    .select()
    .from(schema.betaAdmissions)
    .where(eq(schema.betaAdmissions.id, id))
    .limit(1);

  if (!existing) {
    throw new VibeEasyDbError("admission.not_found");
  }

  return mapRow(existing);
}

/**
 * Checks if a returning user has active, non-revoked admission.
 */
export async function checkUserAdmission(
  db: Database,
  userId: string,
): Promise<BetaAdmission> {
  const uid = userId?.trim();
  if (!uid) {
    throw new VibeEasyDbError("request.validation_failed");
  }

  const admissions = await db
    .select()
    .from(schema.betaAdmissions)
    .where(eq(schema.betaAdmissions.claimedByUserId, uid))
    .orderBy(desc(schema.betaAdmissions.updatedAt));

  if (admissions.length === 0) {
    throw new VibeEasyDbError("admission.not_found");
  }

  // If any claimed admission is active and not revoked, the user is admitted
  const active = admissions.find((a) => a.revokedAt === null);
  if (!active) {
    throw new VibeEasyDbError("admission.revoked");
  }

  return mapRow(active);
}
