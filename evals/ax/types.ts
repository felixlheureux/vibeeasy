import type { AxHarness } from "./harness.js";

/** Record of a single tool invocation made during an AX scenario. */
export interface AxToolCallRecord {
  readonly tool: string;
  readonly arguments: Record<string, unknown>;
  readonly isValidArgument: boolean;
  readonly validationErrors?: string[];
  readonly requestBytes: number;
  readonly responseBytes: number;
  readonly totalBytes: number;
  readonly isError: boolean;
  readonly errorCode?: string;
  readonly isConflict: boolean;
  readonly durationMs: number;
}

/** Structured metrics collected for a single AX evaluation scenario. */
export interface AxScenarioMetrics {
  readonly scenarioName: string;
  readonly success: boolean;
  readonly totalToolCalls: number;
  readonly toolSelections: string[];
  readonly argumentValidityRate: number;
  readonly invalidArgumentCalls: number;
  readonly totalRequestBytes: number;
  readonly totalResponseBytes: number;
  readonly totalPayloadBytes: number;
  readonly conflictCount: number;
  readonly recoverySuccess: boolean;
  readonly retryCount: number;
  readonly unsafeRetryCount: number;
  readonly durationMs: number;
  readonly details?: Record<string, unknown>;
}

/** Result of executing an AX scenario. */
export interface AxScenarioResult {
  readonly scenarioName: string;
  readonly success: boolean;
  readonly error?: string;
  readonly metrics: AxScenarioMetrics;
  readonly toolCalls: readonly AxToolCallRecord[];
}

/** An executable deterministic AX evaluation scenario. */
export interface AxScenario {
  readonly name: string;
  readonly description: string;
  run(harness: AxHarness): Promise<AxScenarioResult>;
}

/** Aggregate metrics summary across an evaluation run. */
export interface AxRunSummary {
  readonly totalScenarios: number;
  readonly passedScenarios: number;
  readonly failedScenarios: number;
  readonly results: readonly AxScenarioResult[];
  readonly totalToolCalls: number;
  readonly totalPayloadBytes: number;
  readonly totalConflicts: number;
  readonly totalRecoveries: number;
  readonly totalUnsafeRetries: number;
  readonly totalInvalidArguments: number;
  readonly durationMs: number;
}
