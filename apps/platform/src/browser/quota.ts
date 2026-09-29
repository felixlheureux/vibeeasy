import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";

export interface BrowserQuotaEntry {
  projectId: string;
  generation: string;
  sessionId?: string;
  claimedAt: number;
}

export interface BrowserQuota {
  claim(
    userId: string,
    projectId: string,
    generation: string,
    limit: number,
  ): Promise<boolean>;
  publish(
    userId: string,
    projectId: string,
    generation: string,
    sessionId: string,
  ): Promise<boolean>;
  release(userId: string, projectId: string, generation: string): Promise<void>;
  entries(userId: string): Promise<BrowserQuotaEntry[]>;
}

// A pending acquisition cannot be kept alive after its Worker request disappears.
// Browser Run's maximum inactivity timeout is ten minutes; this longer grace
// period prevents an unknown acquisition from being reclaimed while it may live.
const ABANDONED_CLAIM_MS = 20 * 60_000;

/** One SQLite-backed object per authenticated user; only the browser service calls it. */
export class BrowserQuotaLedger extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS browser_slots (project_id TEXT PRIMARY KEY, generation TEXT NOT NULL, session_id TEXT, claimed_at INTEGER NOT NULL)",
      );
    });
  }

  claim(projectId: string, generation: string, limit: number): boolean {
    const now = Date.now();
    this.ctx.storage.sql.exec(
      "DELETE FROM browser_slots WHERE session_id IS NULL AND claimed_at < ?",
      now - ABANDONED_CLAIM_MS,
    );
    const count = this.ctx.storage.sql
      .exec<{ count: number }>("SELECT count(*) AS count FROM browser_slots")
      .one().count;
    if (count >= limit) return false;
    const result = this.ctx.storage.sql.exec(
      "INSERT INTO browser_slots (project_id, generation, claimed_at) VALUES (?, ?, ?) ON CONFLICT (project_id) DO NOTHING RETURNING project_id",
      projectId,
      generation,
      now,
    );
    return result.toArray().length === 1;
  }

  publish(projectId: string, generation: string, sessionId: string): boolean {
    const result = this.ctx.storage.sql.exec(
      "UPDATE browser_slots SET session_id = ? WHERE project_id = ? AND generation = ? RETURNING project_id",
      sessionId,
      projectId,
      generation,
    );
    return result.toArray().length === 1;
  }

  release(projectId: string, generation: string): void {
    this.ctx.storage.sql.exec(
      "DELETE FROM browser_slots WHERE project_id = ? AND generation = ?",
      projectId,
      generation,
    );
  }

  entries(): BrowserQuotaEntry[] {
    return this.ctx.storage.sql
      .exec<{
        project_id: string;
        generation: string;
        session_id: string | null;
        claimed_at: number;
      }>(
        "SELECT project_id, generation, session_id, claimed_at FROM browser_slots",
      )
      .toArray()
      .map((row) => ({
        projectId: row.project_id,
        generation: row.generation,
        ...(row.session_id ? { sessionId: row.session_id } : {}),
        claimedAt: row.claimed_at,
      }));
  }
}

export function createBrowserQuota(
  namespace: Env["BROWSER_QUOTA"],
): BrowserQuota {
  const stub = (userId: string) => namespace.get(namespace.idFromName(userId));
  return {
    claim: (userId, projectId, generation, limit) =>
      stub(userId).claim(projectId, generation, limit),
    publish: (userId, projectId, generation, sessionId) =>
      stub(userId).publish(projectId, generation, sessionId),
    release: (userId, projectId, generation) =>
      stub(userId).release(projectId, generation),
    entries: (userId) => stub(userId).entries(),
  };
}
