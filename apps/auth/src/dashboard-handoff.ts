import {
  DASHBOARD_HANDOFF_TTL_SECONDS,
  DASHBOARD_HANDOFF_NONCE_BYTES,
  DashboardReturnPathSchema,
} from "@vibeeasy/contracts";
import { checkUserAdmission, type Database, schema } from "@vibeeasy/db";
import { and, eq, gt, inArray, isNull, lt, or } from "drizzle-orm";
import { isAPIError } from "better-auth/api";
import type { createAuth } from "./auth.js";

const intents = schema.dashboardHandoffs;
const EXPIRED_INTENT_CLEANUP_BATCH = 100;
export class HandoffRejected extends Error {
  constructor() {
    super("dashboard_handoff_rejected");
  }
}

export function handoffNonce(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(DASHBOARD_HANDOFF_NONCE_BYTES)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function handoffHash(value: string): Promise<string> {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Auth owns identity; this service owns only the short-lived continuation intent. */
export class DashboardHandoffService {
  constructor(
    private readonly db: Database,
    private readonly auth: ReturnType<typeof createAuth>,
    private readonly audience: string,
  ) {}

  private async liveSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session || session.session.expiresAt <= new Date())
      throw new HandoffRejected();
    try {
      await checkUserAdmission(this.db, session.user.id);
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        String(error.code).startsWith("admission.")
      )
        throw new HandoffRejected();
      throw error;
    }
    return session;
  }

  async start(
    input: { browserProof: string; audience: string; returnPath: string },
    headers: Headers,
  ) {
    if (
      input.audience !== this.audience ||
      !DashboardReturnPathSchema.safeParse(input.returnPath).success
    )
      throw new HandoffRejected();
    const existing = await this.auth.api.getSession({ headers });
    if (existing) await this.liveSession(headers);
    const expired = await this.db
      .select({ id: intents.id })
      .from(intents)
      .where(lt(intents.expiresAt, new Date()))
      .limit(EXPIRED_INTENT_CLEANUP_BATCH);
    if (expired.length)
      await this.db.delete(intents).where(
        and(
          inArray(
            intents.id,
            expired.map((row) => row.id),
          ),
          lt(intents.expiresAt, new Date()),
        ),
      );
    const id = handoffNonce();
    await this.db.insert(intents).values({
      id,
      audience: this.audience,
      returnPath: input.returnPath,
      browserHash: await handoffHash(input.browserProof),
      expectedUserId: existing?.user.id,
      expiresAt: new Date(Date.now() + DASHBOARD_HANDOFF_TTL_SECONDS * 1000),
    });
    return id;
  }

  async bind(intent: string, authProof: string) {
    const hash = await handoffHash(authProof);
    const [row] = await this.db
      .update(intents)
      .set({ authBrowserHash: hash })
      .where(
        and(
          eq(intents.id, intent),
          eq(intents.audience, this.audience),
          gt(intents.expiresAt, new Date()),
          isNull(intents.receiptHash),
          or(
            isNull(intents.authBrowserHash),
            eq(intents.authBrowserHash, hash),
          ),
        ),
      )
      .returning({ id: intents.id });
    if (!row) throw new HandoffRejected();
  }

  async complete(intent: string, authProof: string, headers: Headers) {
    const session = await this.liveSession(headers);
    const authHash = await handoffHash(authProof);
    const [pending] = await this.db
      .select()
      .from(intents)
      .where(
        and(
          eq(intents.id, intent),
          eq(intents.authBrowserHash, authHash),
          eq(intents.audience, this.audience),
          gt(intents.expiresAt, new Date()),
          isNull(intents.receiptHash),
        ),
      );
    if (
      !pending ||
      (pending.expectedUserId && pending.expectedUserId !== session.user.id)
    )
      throw new HandoffRejected();
    // SDK token stays inside Auth. No remote call occurs inside a DB transaction.
    const { token } = await this.auth.api.generateOneTimeToken({ headers });
    const receipt = handoffNonce();
    const [ready] = await this.db
      .update(intents)
      .set({
        receiptHash: await handoffHash(receipt),
        oneTimeToken: token,
        userId: session.user.id,
      })
      .where(
        and(
          eq(intents.id, intent),
          eq(intents.authBrowserHash, authHash),
          isNull(intents.receiptHash),
          gt(intents.expiresAt, new Date()),
        ),
      )
      .returning({ id: intents.id });
    if (!ready) throw new HandoffRejected();
    return receipt;
  }

  async redeem(
    input: {
      intent: string;
      receipt: string;
      browserProof: string;
      audience: string;
    },
    headers: Headers,
  ) {
    if (input.audience !== this.audience) throw new HandoffRejected();
    const existing = await this.auth.api.getSession({ headers });
    const predicate = and(
      eq(intents.id, input.intent),
      eq(intents.audience, this.audience),
      eq(intents.browserHash, await handoffHash(input.browserProof)),
      eq(intents.receiptHash, await handoffHash(input.receipt)),
      gt(intents.expiresAt, new Date()),
      ...(existing ? [eq(intents.userId, existing.user.id)] : []),
    );
    // PostgreSQL DELETE RETURNING is the cross-instance single-consumer guard.
    // Once consumed, any uncertain outcome requires session inspection / a fresh intent.
    const [row] = await this.db.delete(intents).where(predicate).returning();
    if (
      !row?.oneTimeToken ||
      !row.userId ||
      !DashboardReturnPathSchema.safeParse(row.returnPath).success
    )
      throw new HandoffRejected();
    const verified = await this.auth.api
      .verifyOneTimeToken({
        body: { token: row.oneTimeToken },
        returnHeaders: true,
      })
      .catch((error: unknown) => {
        if (isAPIError(error) && [400, 401, 403].includes(error.statusCode))
          throw new HandoffRejected();
        throw error;
      });
    if (
      verified.response.user.id !== row.userId ||
      verified.response.session.expiresAt <= new Date()
    )
      throw new HandoffRejected();
    // Recheck after SDK consumption and discard all cookies on denial/error.
    const cookies = verified.headers.getSetCookie();
    const projected = new Headers({
      Cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; "),
    });
    const live = await this.liveSession(projected);
    if (live.user.id !== row.userId) throw new HandoffRejected();
    return { returnPath: row.returnPath, cookies };
  }
}
