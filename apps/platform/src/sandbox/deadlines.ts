import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";

export const DEFAULT_OPERATION_TIMEOUT_MS =
  DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs;
export const DEFAULT_HEADROOM_MS =
  DEFAULT_RUNTIME_CONFIG.operations.minOperationHeadroomMs;
export const PNPM_INSTALL_CAP_MS =
  DEFAULT_RUNTIME_CONFIG.workspace.pnpmInstallTimeoutMs;
export const GIT_HYDRATE_CAP_MS = 60_000;
export const DEV_SERVER_READY_CAP_MS =
  DEFAULT_RUNTIME_CONFIG.workspace.devServerReadyTimeoutMs;
export const EXEC_DEFAULT_CAP_MS =
  DEFAULT_RUNTIME_CONFIG.workspace.commandTimeoutMs;

export interface IOperationDeadline {
  readonly deadlineMs: number;
  remainingMs(capMs?: number): number;
  ensureHeadroom(requiredMs?: number): void;
  hasTimeFor(requiredMs: number): boolean;
  isExpired(): boolean;
}

export class OperationDeadline implements IOperationDeadline {
  readonly deadlineMs: number;

  constructor(
    timeoutMs: number = DEFAULT_OPERATION_TIMEOUT_MS,
    startTimeMs: number = Date.now(),
  ) {
    this.deadlineMs = startTimeMs + timeoutMs;
  }

  static fromDeadline(deadlineMs: number): OperationDeadline {
    const instance = Object.create(
      OperationDeadline.prototype,
    ) as OperationDeadline;
    Object.defineProperty(instance, "deadlineMs", {
      value: deadlineMs,
      writable: false,
    });
    return instance;
  }

  isExpired(): boolean {
    return Date.now() >= this.deadlineMs;
  }

  remainingMs(capMs?: number): number {
    const remaining = this.deadlineMs - Date.now();
    if (remaining <= 0) {
      throw new VibeEasyError("execution.outcome_unknown", {
        cause: new Error("Operation deadline exceeded"),
      });
    }
    if (capMs !== undefined && capMs > 0) {
      return Math.min(remaining, capMs);
    }
    return remaining;
  }

  ensureHeadroom(requiredMs: number = DEFAULT_HEADROOM_MS): void {
    const remaining = this.deadlineMs - Date.now();
    if (remaining < requiredMs) {
      throw new VibeEasyError("execution.outcome_unknown", {
        cause: new Error(
          `Insufficient time remaining (${remaining}ms < ${requiredMs}ms required headroom)`,
        ),
      });
    }
  }

  hasTimeFor(requiredMs: number): boolean {
    return this.deadlineMs - Date.now() >= requiredMs;
  }
}
