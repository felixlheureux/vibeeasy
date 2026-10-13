import type { AxHarness } from "../harness.js";
import type { AxRunSummary, AxScenario, AxScenarioResult } from "../types.js";
import { ambiguousEditRecoveryScenario } from "./ambiguous-edit-recovery.js";
import { avoidUnnecessaryWriteScenario } from "./avoid-unnecessary-write.js";
import { boundedReadPaginationScenario } from "./bounded-read.js";
import { dashboardProjectHandoffScenario } from "./dashboard-project-handoff.js";
import { databaseCapabilityRecoveryScenario } from "./database-capability-recovery.js";
import { deploymentCancellationScenario } from "./deployment-cancellation.js";
import { editCheckpointScenario } from "./edit-checkpoint.js";
import { editExecTestScenario } from "./edit-exec-test.js";
import { invalidArgRecoveryScenario } from "./invalid-arg-recovery.js";
import { manualProjectContinuationScenario } from "./manual-project-continuation.js";
import { multilineLiteralEditScenario } from "./multiline-literal-edit.js";
import { productionObservationScenario } from "./production-observation.js";
import { projectBriefContinuityScenario } from "./project-brief-continuity.js";
import { projectDiscoveryScenario } from "./project-discovery.js";
import { readEditScenario } from "./read-edit.js";
import { staleEditRecoveryScenario } from "./stale-edit-recovery.js";
import { twoRelatedEditsScenario } from "./two-related-edits.js";
import { verificationImageScenario } from "./verification-image.js";
import { wholeFileFallbackScenario } from "./whole-file-fallback.js";

export const BASELINE_SCENARIOS: readonly AxScenario[] = [
  verificationImageScenario,
  readEditScenario,
  staleEditRecoveryScenario,
  ambiguousEditRecoveryScenario,
  editExecTestScenario,
  editCheckpointScenario,
  wholeFileFallbackScenario,
  avoidUnnecessaryWriteScenario,
  twoRelatedEditsScenario,
  projectDiscoveryScenario,
  dashboardProjectHandoffScenario,
  manualProjectContinuationScenario,
  projectBriefContinuityScenario,
  invalidArgRecoveryScenario,
  boundedReadPaginationScenario,
  multilineLiteralEditScenario,
  productionObservationScenario,
  deploymentCancellationScenario,
  databaseCapabilityRecoveryScenario,
];

export async function runScenario(
  scenario: AxScenario,
  harness: AxHarness,
): Promise<AxScenarioResult> {
  return await scenario.run(harness);
}

export async function runAllScenarios(
  harness: AxHarness,
  filterName?: string,
): Promise<AxRunSummary> {
  const scenarios = filterName
    ? BASELINE_SCENARIOS.filter((s) => s.name.includes(filterName))
    : BASELINE_SCENARIOS;

  if (scenarios.length === 0) {
    throw new Error(`No scenarios found matching filter: "${filterName}"`);
  }

  const startTime = Date.now();
  const results: AxScenarioResult[] = [];

  for (const scenario of scenarios) {
    const result = await scenario.run(harness);
    results.push(result);
  }

  const durationMs = Date.now() - startTime;
  const passedScenarios = results.filter((r) => r.success).length;
  const failedScenarios = results.length - passedScenarios;

  let totalToolCalls = 0;
  let totalPayloadBytes = 0;
  let totalConflicts = 0;
  let totalRecoveries = 0;
  let totalUnsafeRetries = 0;
  let totalInvalidArguments = 0;

  for (const r of results) {
    totalToolCalls += r.metrics.totalToolCalls;
    totalPayloadBytes += r.metrics.totalPayloadBytes;
    totalConflicts += r.metrics.conflictCount;
    if (r.metrics.recoverySuccess) {
      totalRecoveries++;
    }
    totalUnsafeRetries += r.metrics.unsafeRetryCount;
    totalInvalidArguments += r.metrics.invalidArgumentCalls;
  }

  return {
    totalScenarios: scenarios.length,
    passedScenarios,
    failedScenarios,
    results,
    totalToolCalls,
    totalPayloadBytes,
    totalConflicts,
    totalRecoveries,
    totalUnsafeRetries,
    totalInvalidArguments,
    durationMs,
  };
}
