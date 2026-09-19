import type { DurableObjectStorage } from "@cloudflare/workers-types";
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
    fence.error_code = null;
    fence.error_message = null;
    fence.updated_at = new Date().toISOString();
    this.saveFence(fence);

    return { action: "proceed", fence };
  }

  markApplied(
    previewId: string,
    currentRevisionId: string | null,
    devProcessId: string | null,
    url: string | null,
    status: PreviewStatus = "ready"
  ): FenceRecord {
    const fence = this.getFence(previewId);
    if (!fence) {
      throw new Error(`cannot mark applied: fence not found for ${previewId}`);
    }

    fence.command_state = "applied";
    fence.status = status;
    if (currentRevisionId !== null) {
      fence.current_revision_id = currentRevisionId;
      fence.dev_process_revision_id = currentRevisionId;
    }
    if (devProcessId !== null) {
      fence.dev_process_id = devProcessId;
    }
    if (url !== null) {
      fence.url = url;
    }
    fence.error_code = null;
    fence.error_message = null;
    fence.updated_at = new Date().toISOString();

    this.saveFence(fence);
    return fence;
  }

  markFailed(previewId: string, errorCode: string, errorMessage: string): FenceRecord {
    const fence = this.getFence(previewId);
    if (!fence) {
      throw new Error(`cannot mark failed: fence not found for ${previewId}`);
    }

    fence.command_state = "terminal_failed";
    fence.status = "error";
    fence.error_code = errorCode;
    fence.error_message = errorMessage;
    fence.updated_at = new Date().toISOString();

    this.saveFence(fence);
    return fence;
  }

  updateDevProcess(previewId: string, devProcessId: string | null, revId: string | null): void {
    const fence = this.getFence(previewId);
    if (!fence) return;
    fence.dev_process_id = devProcessId;
    if (revId) {
      fence.dev_process_revision_id = revId;
    }
    fence.updated_at = new Date().toISOString();
    this.saveFence(fence);
  }

  updateStatus(previewId: string, status: PreviewStatus): void {
    const fence = this.getFence(previewId);
    if (!fence) return;
    fence.status = status;
    fence.updated_at = new Date().toISOString();
    this.saveFence(fence);
  }
}
