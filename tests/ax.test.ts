import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AxHarness,
  BASELINE_SCENARIOS,
  runAllScenarios,
  runScenario,
} from "../evals/ax/index.js";
import { ambiguousEditRecoveryScenario } from "../evals/ax/scenarios/ambiguous-edit-recovery.js";
import { avoidUnnecessaryWriteScenario } from "../evals/ax/scenarios/avoid-unnecessary-write.js";
import { invalidArgRecoveryScenario } from "../evals/ax/scenarios/invalid-arg-recovery.js";
import { multilineLiteralEditScenario } from "../evals/ax/scenarios/multiline-literal-edit.js";
import { readEditScenario } from "../evals/ax/scenarios/read-edit.js";
import { staleEditRecoveryScenario } from "../evals/ax/scenarios/stale-edit-recovery.js";

describe("Deterministic AX Evaluation Harness", () => {
  let harness: AxHarness;

  beforeAll(async () => {
    harness = await AxHarness.create();
  });

  afterAll(async () => {
    await harness.close();
  });

  it("contains 8-12 baseline scenarios covering core agent workflows", () => {
    expect(BASELINE_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    expect(BASELINE_SCENARIOS.length).toBeLessThanOrEqual(12);

    const scenarioNames = BASELINE_SCENARIOS.map((s) => s.name);
    expect(scenarioNames).toContain("read-edit");
    expect(scenarioNames).toContain("stale-edit-recovery");
    expect(scenarioNames).toContain("ambiguous-edit-recovery");
    expect(scenarioNames).toContain("edit-exec-test");
    expect(scenarioNames).toContain("edit-checkpoint");
    expect(scenarioNames).toContain("whole-file-fallback");
    expect(scenarioNames).toContain("avoid-unnecessary-write");
    expect(scenarioNames).toContain("two-related-edits");
  });

  it("runs entire baseline scenario corpus deterministically with 100% pass rate", async () => {
    const summary = await runAllScenarios(harness);

    expect(summary.totalScenarios).toBe(BASELINE_SCENARIOS.length);
    expect(summary.passedScenarios).toBe(BASELINE_SCENARIOS.length);
    expect(summary.failedScenarios).toBe(0);
    expect(summary.totalToolCalls).toBeGreaterThanOrEqual(20);
    expect(summary.totalPayloadBytes).toBeGreaterThan(0);
    expect(summary.totalConflicts).toBeGreaterThanOrEqual(2);
    expect(summary.totalRecoveries).toBeGreaterThanOrEqual(2);
    expect(summary.totalUnsafeRetries).toBe(0);
  });

  it("accurately tracks payload bytes and tool selections for read-edit", async () => {
    const result = await runScenario(readEditScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.totalToolCalls).toBe(2);
    expect(result.metrics.toolSelections).toEqual([
      "workspace.read",
      "workspace.edit",
    ]);
    expect(result.metrics.argumentValidityRate).toBe(1);
    expect(result.metrics.invalidArgumentCalls).toBe(0);
    expect(result.metrics.totalRequestBytes).toBeGreaterThan(0);
    expect(result.metrics.totalResponseBytes).toBeGreaterThan(0);
    expect(result.metrics.conflictCount).toBe(0);
    expect(result.metrics.unsafeRetryCount).toBe(0);
  });

  it("captures conflict error and successful recovery for stale edit", async () => {
    const result = await runScenario(staleEditRecoveryScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.totalToolCalls).toBe(3);
    expect(result.metrics.toolSelections).toEqual([
      "workspace.edit",
      "workspace.read",
      "workspace.edit",
    ]);
    expect(result.metrics.conflictCount).toBe(1);
    expect(result.metrics.recoverySuccess).toBe(true);
    expect(result.metrics.unsafeRetryCount).toBe(0);
  });

  it("captures conflict error and successful recovery for ambiguous edit", async () => {
    const result = await runScenario(ambiguousEditRecoveryScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.totalToolCalls).toBe(3);
    expect(result.metrics.toolSelections).toEqual([
      "workspace.edit",
      "workspace.read",
      "workspace.edit",
    ]);
    expect(result.metrics.conflictCount).toBe(1);
    expect(result.metrics.recoverySuccess).toBe(true);
    expect(result.metrics.unsafeRetryCount).toBe(0);
  });

  it("identifies invalid arguments and records recovery", async () => {
    const result = await runScenario(invalidArgRecoveryScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.totalToolCalls).toBe(2);
    expect(result.metrics.invalidArgumentCalls).toBe(1);
    expect(result.metrics.argumentValidityRate).toBe(0.5);
  });

  it("validates old_text === new_text no-op write avoidance", async () => {
    const result = await runScenario(avoidUnnecessaryWriteScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.details).toEqual({
      replacements: 0,
      changed: false,
    });
  });

  it("preserves exact literal syntax in multiline edits without $ substitution traps", async () => {
    const result = await runScenario(multilineLiteralEditScenario, harness);

    expect(result.success).toBe(true);
    expect(result.metrics.details?.literalPreserved).toBe(true);
  });

  it("detects and flags unsafe retries when inspecting is skipped after failure", async () => {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    // 1. Trigger failure on inspect_first tool
    await agent.callTool("workspace.edit", {
      project_id: projectId,
      path: "src/index.ts",
      old_text: "NON_EXISTENT_TEXT",
      new_text: "REPLACEMENT",
    });

    // 2. Unsafely call mutating tool again without inspecting first
    await agent.callTool("workspace.edit", {
      project_id: projectId,
      path: "src/index.ts",
      old_text: "NON_EXISTENT_TEXT",
      new_text: "REPLACEMENT",
    });

    const finalized = metrics.finalizeScenario("unsafe-retry-check", false);
    expect(finalized.metrics.unsafeRetryCount).toBeGreaterThanOrEqual(1);
  });
});
