import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import { VibeEasyError } from "../errors.js";

export interface IOperationDeadline {
  readonly deadlineMs: number;
  remainingMs(capMs?: number): number;
  ensureHeadroom(requiredMs?: number): void;
  hasTimeFor(requiredMs: number): boolean;
  isExpired(): boolean;
}

export class OperationDeadline implements IOperationDeadline {
  readonly deadlineMs: number;
  private readonly headroomMs: number;

  constructor(
    timeoutMs: number = DEFAULT_RUNTIME_CONFIG.operations
      .defaultOperationTimeoutMs,
    startTimeMs: number = Date.now(),
    operations: RuntimeConfig["operations"] = DEFAULT_RUNTIME_CONFIG.operations,
  ) {
    this.deadlineMs = startTimeMs + timeoutMs;
    this.headroomMs = operations.minOperationHeadroomMs;
  }

  static fromDeadline(
    deadlineMs: number,
    operations: RuntimeConfig["operations"] = DEFAULT_RUNTIME_CONFIG.operations,
  ): OperationDeadline {
    const instance = Object.create(
      OperationDeadline.prototype,
    ) as OperationDeadline;
    Object.defineProperty(instance, "deadlineMs", {
      value: deadlineMs,
      writable: false,
    });
    Object.defineProperty(instance, "headroomMs", {
      value: operations.minOperationHeadroomMs,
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

  ensureHeadroom(requiredMs: number = this.headroomMs): void {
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
