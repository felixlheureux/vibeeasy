import {
  type FenceRecord,
  type PreviewStatus,
  StaleGenerationError,
  GenerationConflictError,
} from "./types.js";

export type FenceEvaluationResult =
  | { action: "proceed"; fence: FenceRecord }
  | { action: "idempotent_replay"; fence: FenceRecord }
  | { action: "reconcile_and_finish"; fence: FenceRecord }
  | { action: "terminal_failed"; fence: FenceRecord };

export class GenerationFenceManager {
  private storage: DurableObjectStorage;

  constructor(storage: DurableObjectStorage) {
    this.storage = storage;
    this.initSchema();
  }

  private initSchema(): void {
    this.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS preview_fences (
        preview_id TEXT PRIMARY KEY,
        accepted_generation INTEGER NOT NULL,
        accepted_command TEXT NOT NULL,
        accepted_fingerprint TEXT NOT NULL,
        command_state TEXT NOT NULL,
        current_revision_id TEXT,
        dev_process_id TEXT,
        dev_process_revision_id TEXT,
        preview_token TEXT NOT NULL,
        status TEXT NOT NULL,
        error_code TEXT,
        error_message TEXT,
        url TEXT,
        updated_at TEXT NOT NULL
      );
    `);
    const columns = this.storage.sql.exec("PRAGMA table_info(preview_fences)").toArray();
    if (!columns.some((column) => column.name === "dev_process_generation")) {
      this.storage.sql.exec("ALTER TABLE preview_fences ADD COLUMN dev_process_generation INTEGER");
    }
  }

  getFence(previewId: string): FenceRecord | null {
    const cursor = this.storage.sql.exec(
      "SELECT * FROM preview_fences WHERE preview_id = ?",
      previewId
    );
    const rows = [...cursor];
    if (rows.length === 0) return null;
    return rows[0] as unknown as FenceRecord;
  }

  saveFence(record: FenceRecord): void {
    this.storage.sql.exec(
      `INSERT INTO preview_fences (
        preview_id, accepted_generation, accepted_command, accepted_fingerprint,
        command_state, current_revision_id, dev_process_id, dev_process_revision_id,
        preview_token, status, error_code, error_message, url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(preview_id) DO UPDATE SET
        accepted_generation = excluded.accepted_generation,
        accepted_command = excluded.accepted_command,
        accepted_fingerprint = excluded.accepted_fingerprint,
        command_state = excluded.command_state,
        current_revision_id = excluded.current_revision_id,
        dev_process_id = excluded.dev_process_id,
        dev_process_revision_id = excluded.dev_process_revision_id,
        preview_token = excluded.preview_token,
        status = excluded.status,
        error_code = excluded.error_code,
        error_message = excluded.error_message,
        url = excluded.url,
        updated_at = excluded.updated_at
      `,
      record.preview_id,
      record.accepted_generation,
      record.accepted_command,
      record.accepted_fingerprint,
      record.command_state,
      record.current_revision_id,
      record.dev_process_id,
      record.dev_process_revision_id,
      record.preview_token,
      record.status,
      record.error_code,
      record.error_message,
      record.url,
      record.updated_at
    );
  }

  /**
   * Evaluates an incoming command against the persisted generation fence.
   * Enforces monotonicity, conflict rejection, and crash-safe idempotency.
   */
  evaluateFence(
    previewId: string,
    reqGen: number,
    command: string,
    fingerprint: string,
    initialToken: string
  ): FenceEvaluationResult {
    let fence = this.getFence(previewId);

    // Initial command for preview
    if (!fence) {
      fence = {
        preview_id: previewId,
        accepted_generation: reqGen,
        accepted_command: command,
        accepted_fingerprint: fingerprint,
        command_state: "applying",
        current_revision_id: null,
        dev_process_id: null,
        dev_process_revision_id: null,
        preview_token: initialToken,
        status: "pending",
        error_code: null,
        error_message: null,
        url: null,
        updated_at: new Date().toISOString(),
      };
      this.saveFence(fence);
      return { action: "proceed", fence };
    }

    // 1. Monotonicity check: strictly stale generation is rejected immediately
    if (reqGen < fence.accepted_generation) {
      throw new StaleGenerationError(fence.accepted_generation);
    }

    // 2. Equal generation check
    if (reqGen === fence.accepted_generation) {
      // Conflicting command or different fingerprint at same generation
      if (fingerprint !== fence.accepted_fingerprint) {
        throw new GenerationConflictError(
          fence.accepted_generation,
          `conflicting command or fingerprint at same generation (accepted: ${fence.accepted_fingerprint}, requested: ${fingerprint})`
        );
      }

      // Idempotent retry of completed mutation
      if (fence.command_state === "applied") {
        return { action: "idempotent_replay", fence };
      }

      // Previous attempt failed terminally
      if (fence.command_state === "terminal_failed") {
        return { action: "terminal_failed", fence };
      }

      // Interrupted during execution (worker restarted or network died while 'applying')
      return { action: "reconcile_and_finish", fence };
    }

    // 3. Generation is strictly greater: advance fence and enter 'applying' state
    fence.accepted_generation = reqGen;
    fence.accepted_command = command;
    fence.accepted_fingerprint = fingerprint;
    fence.command_state = "applying";
    fence.status = "pending";
    fence.error_code = null;
    fence.error_message = null;
    fence.updated_at = new Date().toISOString();
    this.saveFence(fence);

    return { action: "proceed", fence };
  }

  assertCurrent(previewId: string, generation: number, fingerprint: string): FenceRecord {
    const fence = this.getFence(previewId);
    if (!fence || fence.accepted_generation !== generation) {
      throw new StaleGenerationError(fence?.accepted_generation ?? 0);
    }
    if (fence.accepted_fingerprint !== fingerprint) {
      throw new GenerationConflictError(generation);
    }
    return fence;
  }

  private checkpoint(previewId: string, generation: number, fingerprint: string,
    changes: Partial<FenceRecord>): FenceRecord {
    const entries = Object.entries({ ...changes, updated_at: new Date().toISOString() });
    const result = this.storage.sql.exec(
      `UPDATE preview_fences SET ${entries.map(([key]) => `${key} = ?`).join(", ")}
       WHERE preview_id = ? AND accepted_generation = ? AND accepted_fingerprint = ?
       RETURNING *`,
      ...entries.map(([, value]) => value as string | number | null),
      previewId, generation, fingerprint,
    ).toArray();
    if (result.length === 0) {
      this.assertCurrent(previewId, generation, fingerprint);
      throw new Error("preview checkpoint failed");
    }
    return result[0] as unknown as FenceRecord;
  }

  markApplied(previewId: string, generation: number, fingerprint: string,
    currentRevisionId: string | null, devProcessId: string | null,
    url: string | null, status: PreviewStatus = "ready"): FenceRecord {
    return this.checkpoint(previewId, generation, fingerprint, {
      command_state: "applied", status, current_revision_id: currentRevisionId,
      dev_process_revision_id: devProcessId ? currentRevisionId : null,
      dev_process_id: devProcessId, dev_process_generation: devProcessId ? generation : null, url, error_code: null, error_message: null,
    });
  }

  markFailed(previewId: string, generation: number, fingerprint: string,
    errorCode: string, errorMessage: string): FenceRecord {
    return this.checkpoint(previewId, generation, fingerprint, {
      command_state: "terminal_failed", status: "error",
      error_code: errorCode, error_message: errorMessage,
    });
  }

  updateDevProcess(previewId: string, generation: number, fingerprint: string,
    devProcessId: string | null, revId: string | null): void {
    this.checkpoint(previewId, generation, fingerprint, {
      dev_process_id: devProcessId, dev_process_revision_id: revId,
      dev_process_generation: devProcessId ? generation : null,
    });
  }
}
