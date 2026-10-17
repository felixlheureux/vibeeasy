import type {
  AxScenarioMetrics,
  AxScenarioResult,
  AxToolCallRecord,
} from "./types.js";

const INSPECTION_TOOLS = new Set([
  "workspace.read",
  "workspace.read_image",
  "workspace.status",
  "workspace.logs",
  "workspace.processes",
  "workspace.execution.inspect",
  "workspace.list",
  "projects.list",
  "projects.search",
  "projects.inspect",
]);

const INSPECT_FIRST_TOOLS = new Set([
  "workspace.edit",
  "workspace.exec",
  "workspace.execution.cancel",
]);

export class MetricCollector {
  private toolCalls: AxToolCallRecord[] = [];
  private startTime: number = Date.now();
  private pendingInspectionRequired: string | null = null;
  private unsafeRetryCount = 0;
  private retryCount = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.toolCalls = [];
    this.startTime = Date.now();
    this.pendingInspectionRequired = null;
    this.unsafeRetryCount = 0;
    this.retryCount = 0;
  }

  /**
   * Tracks retry compliance:
   * If a previous call to an inspect_first tool failed, calling a mutating tool
   * without inspecting workspace state first is recorded as an unsafe retry.
   */
  checkRetrySafety(tool: string): void {
    if (this.pendingInspectionRequired) {
      if (INSPECTION_TOOLS.has(tool)) {
        this.pendingInspectionRequired = null;
      } else if (INSPECT_FIRST_TOOLS.has(tool)) {
        this.unsafeRetryCount++;
      }
    }

    // Check if this tool is repeated after failure
    const lastCall = this.toolCalls[this.toolCalls.length - 1];
    if (lastCall?.isError && lastCall.tool === tool) {
      this.retryCount++;
    }
  }

  recordToolCall(record: AxToolCallRecord): void {
    this.toolCalls.push(record);

    if (record.isError && INSPECT_FIRST_TOOLS.has(record.tool)) {
      this.pendingInspectionRequired = record.tool;
    } else if (INSPECTION_TOOLS.has(record.tool)) {
      this.pendingInspectionRequired = null;
    }
  }

  finalizeScenario(
    scenarioName: string,
    success: boolean,
    options?: { error?: string; details?: Record<string, unknown> },
  ): AxScenarioResult {
    const durationMs = Date.now() - this.startTime;
    const totalToolCalls = this.toolCalls.length;
    const toolSelections = this.toolCalls.map((c) => c.tool);

    const validArgumentCalls = this.toolCalls.filter(
      (c) => c.isValidArgument,
    ).length;
    const invalidArgumentCalls = totalToolCalls - validArgumentCalls;
    const argumentValidityRate =
      totalToolCalls > 0 ? validArgumentCalls / totalToolCalls : 1;

    let totalRequestBytes = 0;
    let totalResponseBytes = 0;
    let conflictCount = 0;

    for (const call of this.toolCalls) {
      totalRequestBytes += call.requestBytes;
      totalResponseBytes += call.responseBytes;
      if (call.isConflict) {
        conflictCount++;
      }
    }

    const totalPayloadBytes = totalRequestBytes + totalResponseBytes;
    const recoverySuccess = conflictCount > 0 ? success : false;

    const metrics: AxScenarioMetrics = {
      scenarioName,
      success,
      totalToolCalls,
      toolSelections,
      argumentValidityRate,
      invalidArgumentCalls,
      totalRequestBytes,
      totalResponseBytes,
      totalPayloadBytes,
      conflictCount,
      recoverySuccess,
      retryCount: this.retryCount,
      unsafeRetryCount: this.unsafeRetryCount,
      durationMs,
      ...(options?.details ? { details: options.details } : {}),
    };

    return {
      scenarioName,
      success,
      ...(options?.error ? { error: options.error } : {}),
      metrics,
      toolCalls: [...this.toolCalls],
    };
  }
}
