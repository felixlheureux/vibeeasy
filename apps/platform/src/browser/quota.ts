import { DurableObject } from "cloudflare:workers";
import type { RuntimeConfig } from "@vibeeasy/config";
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
  beginAcquire(
    userId: string,
    projectId: string,
    generation: string,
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

// Only a claim that has not begun provider acquisition may expire by time.
// Retain it through the normal operation budget and configured idle window;
// once acquire begins, time alone cannot prove that no session exists.
export function pendingClaimTtlMs(
  config: Pick<RuntimeConfig, "browser" | "operations">,
): number {
  return (
    config.operations.defaultOperationTimeoutMs +
    config.browser.sessionIdleTimeoutMs
  );
}

/** One SQLite-backed object per authenticated user; only the browser service calls it. */
export class BrowserQuotaLedger extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        "CREATE TABLE IF NOT EXISTS browser_slots (project_id TEXT PRIMARY KEY, generation TEXT NOT NULL, session_id TEXT, claimed_at INTEGER NOT NULL, acquiring INTEGER NOT NULL DEFAULT 1)",
      );
      const columns = this.ctx.storage.sql
        .exec<{ name: string }>("PRAGMA table_info(browser_slots)")
        .toArray();
      if (!columns.some((column) => column.name === "acquiring")) {
        // Existing unpublished rows may already have contacted Browser Run.
        this.ctx.storage.sql.exec(
          "ALTER TABLE browser_slots ADD COLUMN acquiring INTEGER NOT NULL DEFAULT 1",
        );
      }
    });
  }

  claim(
    projectId: string,
    generation: string,
    limit: number,
    pendingClaimTtlMs: number,
  ): boolean {
    const now = Date.now();
    return this.ctx.storage.transactionSync(() => {
      this.ctx.storage.sql.exec(
        "DELETE FROM browser_slots WHERE session_id IS NULL AND acquiring = 0 AND claimed_at < ?",
        now - pendingClaimTtlMs,
      );
      const count = this.ctx.storage.sql
        .exec<{ count: number }>("SELECT count(*) AS count FROM browser_slots")
        .one().count;
      if (count >= limit) return false;
      const result = this.ctx.storage.sql.exec(
        "INSERT INTO browser_slots (project_id, generation, claimed_at, acquiring) VALUES (?, ?, ?, 0) ON CONFLICT (project_id) DO NOTHING RETURNING project_id",
        projectId,
        generation,
        now,
      );
      return result.toArray().length === 1;
    });
  }

  beginAcquire(projectId: string, generation: string): boolean {
    return (
      this.ctx.storage.sql
        .exec(
          "UPDATE browser_slots SET acquiring = 1 WHERE project_id = ? AND generation = ? AND session_id IS NULL RETURNING project_id",
          projectId,
          generation,
        )
        .toArray().length === 1
    );
  }

  publish(projectId: string, generation: string, sessionId: string): boolean {
    const result = this.ctx.storage.sql.exec(
      "UPDATE browser_slots SET session_id = ? WHERE project_id = ? AND generation = ? AND acquiring = 1 RETURNING project_id",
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
  runtimeConfig: RuntimeConfig,
): BrowserQuota {
  const stub = (userId: string) => namespace.get(namespace.idFromName(userId));
  const ttlMs = pendingClaimTtlMs(runtimeConfig);
  return {
    claim: (userId, projectId, generation, limit) =>
      stub(userId).claim(projectId, generation, limit, ttlMs),
    beginAcquire: (userId, projectId, generation) =>
      stub(userId).beginAcquire(projectId, generation),
    publish: (userId, projectId, generation, sessionId) =>
      stub(userId).publish(projectId, generation, sessionId),
    release: (userId, projectId, generation) =>
      stub(userId).release(projectId, generation),
    entries: (userId) => stub(userId).entries(),
  };
}
