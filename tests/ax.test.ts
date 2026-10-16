import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { VibeEasyError } from "../apps/platform/src/errors.js";
import {
  AxHarness,
  BASELINE_SCENARIOS,
  MCP_SERVER_INSTRUCTIONS,
  runAllScenarios,
  runScenario,
} from "../evals/ax/index.js";
import { editExecTestScenario } from "../evals/ax/scenarios/edit-exec-test.js";
import type { AxScenarioResult } from "../evals/ax/types.js";

function baselineResult(
  results: readonly AxScenarioResult[],
  scenarioName: string,
): AxScenarioResult {
  const matches = results.filter(
    (result) => result.scenarioName === scenarioName,
  );
  expect(matches, `${scenarioName}: exactly one baseline result`).toHaveLength(
    1,
  );
  return matches[0] as AxScenarioResult;
}

describe("Deterministic AX Evaluation Harness", () => {
  let harness: AxHarness;

  beforeAll(async () => {
    harness = await AxHarness.create();
  });

  afterAll(async () => {
    await harness.close();
  });

  it("chooses suitable included starters from content without server instructions or a technical interview", async () => {
    const plainHarness = await AxHarness.create(undefined, false);
    try {
      const tools = await plainHarness.agent.listTools();
      const catalogTool = tools.tools.find(
        (tool) => tool.name === "projects.catalog",
      );
      expect(catalogTool?.description).toContain("user's goal");
      expect(catalogTool?.description).toContain(
        "avoid routine framework questions",
      );
      const result = await plainHarness.agent.callTool("projects.catalog", {});
      expect(result.isError).not.toBe(true);
      // Deliberately discard structuredContent: older hosts expose only model text.
      const text = result.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");
      for (const [goal, bestFor, key] of [
        ["Make me a tip calculator", "Calculators", "basic"],
        ["Build my photography portfolio", "Portfolios", "website"],
        ["Make a game my kids can play on a phone", "Arcade", "game"],
        [
          "Build a business tool where users sign in and save shared data",
          "Business tools",
          "app",
        ],
      ]) {
        const row = text.split("\n").find((line) => line.includes(bestFor));
        expect(row, goal).toContain(`key: ${key}`);
        expect(row, goal).toContain("available: true");
        expect(row, goal).toContain("inclusion: included");
      }
      expect(text).toContain("coming_later: Multiplayer");
      expect(text).toContain("This read creates nothing");
      expect(
        plainHarness.metrics.finalizeScenario("catalog", true).metrics
          .toolSelections,
      ).toEqual(["projects.catalog"]);
    } finally {
      await plainHarness.close();
    }
  });

  it.each(["not_included", "unknown"] as const)(
    "hands %s Database access to the human dashboard using content only, without purchase or source work",
    async (inclusion) => {
      const restricted = await AxHarness.create(undefined, false, inclusion);
      try {
        const tools = (await restricted.agent.listTools()).tools;
        expect(
          tools.find((tool) => tool.name === "projects.database.enable")
            ?.description,
        ).toContain("human dashboard; never purchase/upgrade");
        const result = await restricted.agent.callTool(
          "projects.database.enable",
          {
            project_id: restricted.projectId,
          },
        );
        expect(result.isError).toBe(true);
        const content = result.content.find((block) => block.type === "text");
        const error = JSON.parse(content?.type === "text" ? content.text : "");
        expect(error).toMatchObject({
          code:
            inclusion === "unknown"
              ? "project.entitlement_unknown"
              : "project.entitlement_required",
          retry: "after_user_action",
          next_action: "open_dashboard",
        });
        expect(JSON.stringify(error)).toContain(
          "An agent cannot purchase or upgrade access",
        );
        expect(JSON.stringify(error)).not.toContain("https://");
        expect(
          tools.some((tool) =>
            /purchase|upgrade|checkout|multiplayer|accounts\.enable/.test(
              tool.name,
            ),
          ),
        ).toBe(false);
        // Scripted recovery stops at the human handoff, without retrying or editing.
        expect(
          restricted.metrics.finalizeScenario("database-denied", true).metrics
            .toolSelections,
        ).toEqual(["projects.database.enable"]);
        expect(restricted.runtime.commandsRun).toHaveLength(0);
        expect(restricted.runtime.checkpoints).toHaveLength(0);
      } finally {
        await restricted.close();
      }
    },
  );

  it("covers core agent workflows and Project brief continuity", () => {
    expect(BASELINE_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    expect(BASELINE_SCENARIOS.length).toBe(19);
    expect(BASELINE_SCENARIOS.map((scenario) => scenario.name)).toContain(
      "database-capability-recovery",
    );
    expect(BASELINE_SCENARIOS.map((scenario) => scenario.name)).toContain(
      "production-observation",
    );
    expect(BASELINE_SCENARIOS.map((s) => s.name)).toContain(
      "project-brief-continuity",
    );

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

  it("runs entire baseline scenario corpus once with aggregate and detailed assertions", async () => {
    const summary = await runAllScenarios(harness);

    expect(summary.totalScenarios).toBe(BASELINE_SCENARIOS.length);
    expect(summary.results, "baseline: one result per scenario").toHaveLength(
      BASELINE_SCENARIOS.length,
    );
    expect(
      summary.results.map((result) => result.scenarioName).sort(),
      "baseline: exact scenario inventory",
    ).toEqual(BASELINE_SCENARIOS.map((scenario) => scenario.name).sort());
    for (const scenario of BASELINE_SCENARIOS) {
      const result = baselineResult(summary.results, scenario.name);
      expect(result.success, `${scenario.name}: success`).toBe(true);
    }
    expect(summary.passedScenarios).toBe(BASELINE_SCENARIOS.length);
    expect(summary.failedScenarios).toBe(0);
    expect(summary.totalToolCalls).toBeGreaterThanOrEqual(20);
    expect(summary.totalPayloadBytes).toBeGreaterThan(0);
    expect(summary.totalConflicts).toBeGreaterThanOrEqual(2);
    expect(summary.totalRecoveries).toBeGreaterThanOrEqual(2);
    expect(summary.totalUnsafeRetries).toBe(0);

    let result = baselineResult(summary.results, "read-edit");
    expect(result.metrics.totalToolCalls, "read-edit: call count").toBe(2);
    expect(result.metrics.toolSelections, "read-edit: tool order").toEqual([
      "workspace.read",
      "workspace.edit",
    ]);
    expect(
      result.metrics.argumentValidityRate,
      "read-edit: argument validity",
    ).toBe(1);
    expect(
      result.metrics.invalidArgumentCalls,
      "read-edit: invalid arguments",
    ).toBe(0);
    expect(
      result.metrics.totalRequestBytes,
      "read-edit: request bytes",
    ).toBeGreaterThan(0);
    expect(
      result.metrics.totalResponseBytes,
      "read-edit: response bytes",
    ).toBeGreaterThan(0);
    expect(result.metrics.conflictCount, "read-edit: conflicts").toBe(0);
    expect(result.metrics.unsafeRetryCount, "read-edit: unsafe retries").toBe(
      0,
    );

    result = baselineResult(summary.results, "edit-exec-test");
    expect(result.metrics.toolSelections, "edit-exec-test: tool order").toEqual(
      [
        "workspace.read",
        "workspace.edit",
        "workspace.exec",
        "workspace.ensure",
        "workspace.exec",
        "workspace.read_image",
        "workspace.exec",
        "workspace.checkpoint",
      ],
    );
    expect(
      result.metrics.invalidArgumentCalls,
      "edit-exec-test: invalid arguments",
    ).toBe(0);
    expect(
      result.metrics.unsafeRetryCount,
      "edit-exec-test: unsafe retries",
    ).toBe(0);
    expect(
      result.toolCalls[0]?.arguments.project_id,
      "edit-exec-test: selected Project ID",
    ).toBe(harness.projectId);
    for (const call of result.toolCalls) {
      expect(
        Object.hasOwn(call.arguments, "approved"),
        "edit-exec-test: no approved input",
      ).toBe(false);
      expect(
        Object.hasOwn(call.arguments, "confirmed"),
        "edit-exec-test: no confirmed input",
      ).toBe(false);
    }

    result = baselineResult(summary.results, "stale-edit-recovery");
    expect(
      result.metrics.totalToolCalls,
      "stale-edit-recovery: call count",
    ).toBe(result.metrics.toolSelections.length);
    expect(
      result.metrics.toolSelections,
      "stale-edit-recovery: tool order",
    ).toEqual([
      "projects.search",
      "projects.inspect",
      "workspace.read",
      "workspace.edit",
      "workspace.read",
      "workspace.edit",
      "workspace.exec",
      "workspace.read",
    ]);
    expect(
      result.metrics.conflictCount,
      "stale-edit-recovery: conflict count",
    ).toBe(1);
    expect(
      result.metrics.recoverySuccess,
      "stale-edit-recovery: recovery",
    ).toBe(true);
    expect(
      result.metrics.unsafeRetryCount,
      "stale-edit-recovery: unsafe retries",
    ).toBe(0);

    result = baselineResult(summary.results, "ambiguous-edit-recovery");
    expect(
      result.metrics.totalToolCalls,
      "ambiguous-edit-recovery: call count",
    ).toBe(3);
    expect(
      result.metrics.toolSelections,
      "ambiguous-edit-recovery: tool order",
    ).toEqual(["workspace.edit", "workspace.read", "workspace.edit"]);
    expect(
      result.metrics.conflictCount,
      "ambiguous-edit-recovery: conflict count",
    ).toBe(1);
    expect(
      result.metrics.recoverySuccess,
      "ambiguous-edit-recovery: recovery",
    ).toBe(true);
    expect(
      result.metrics.unsafeRetryCount,
      "ambiguous-edit-recovery: unsafe retries",
    ).toBe(0);

    result = baselineResult(summary.results, "invalid-arg-recovery");
    expect(
      result.metrics.totalToolCalls,
      "invalid-arg-recovery: call count",
    ).toBe(4);
    expect(
      result.metrics.invalidArgumentCalls,
      "invalid-arg-recovery: invalid calls",
    ).toBe(1);
    expect(
      result.metrics.argumentValidityRate,
      "invalid-arg-recovery: validity rate",
    ).toBe(0.75);
    expect(
      result.metrics.details,
      "invalid-arg-recovery: useful cause and unknown inspection",
    ).toMatchObject({
      usefulCauseRetained: true,
      unknownInspectedWithoutReplay: true,
    });
    expect(
      result.metrics.toolSelections.at(-1),
      "invalid-arg-recovery: final status inspection",
    ).toBe("workspace.status");

    result = baselineResult(summary.results, "avoid-unnecessary-write");
    expect(
      result.metrics.details,
      "avoid-unnecessary-write: no-op details",
    ).toEqual({
      replacements: 0,
      changed: false,
    });

    result = baselineResult(summary.results, "multiline-literal-edit");
    expect(
      result.metrics.details?.literalPreserved,
      "multiline-literal-edit: literal preserved",
    ).toBe(true);

    // Finalized metrics and call records must survive the collector's next reset.
    const readEdit = baselineResult(summary.results, "read-edit");
    harness.reset();
    expect(
      readEdit.metrics.totalToolCalls,
      "read-edit: retained call count after reset",
    ).toBe(2);
    expect(
      readEdit.toolCalls,
      "read-edit: retained calls after reset",
    ).toHaveLength(2);
  });

  it("creates explicit new-game intent, keeps brainstorm read-only and recovers a lost response", async () => {
    const { dashboardProjectHandoffScenario } = await import(
      "../evals/ax/scenarios/dashboard-project-handoff.js"
    );
    const result = await runScenario(dashboardProjectHandoffScenario, harness);
    expect(result.success).toBe(true);
    expect(result.metrics.toolSelections).toEqual([
      "projects.list",
      "projects.catalog",
      "projects.create",
      "projects.search",
      "projects.inspect",
      "workspace.read",
    ]);
    expect(result.metrics.details).toMatchObject({
      intent: "build me a new game",
      recovery: "search/inspect same Project",
    });
    expect(result.metrics.invalidArgumentCalls).toBe(0);
    expect(harness.runtime.commandsRun).toHaveLength(0);
    expect(harness.runtime.checkpoints).toHaveLength(0);
  });

  it("continues a manual handoff with the exact ID and preserves source without another creation", async () => {
    const { manualProjectContinuationScenario } = await import(
      "../evals/ax/scenarios/manual-project-continuation.js"
    );
    const result = await runScenario(
      manualProjectContinuationScenario,
      harness,
    );
    expect(result.success).toBe(true);
    expect(result.metrics.toolSelections).toEqual([
      "projects.inspect",
      "workspace.read",
      "workspace.read",
      "workspace.read",
    ]);
    expect(
      result.toolCalls.every(
        (call) => call.arguments.project_id === harness.projectId,
      ),
    ).toBe(true);
    expect(harness.runtime.commandsRun).toHaveLength(0);
    expect(harness.runtime.checkpoints).toHaveLength(0);
  });

  it.each([
    "project.entitlement_required",
    "project.entitlement_unknown",
    "project.quota_exceeded",
  ] as const)(
    "stops new creation after %s even after an included catalog read",
    async (code) => {
      harness.reset();
      harness.setProjectAvailable(false);
      try {
        const before = harness.runtime.getFile("src/math.ts");
        const catalog = await harness.agent.callTool("projects.catalog", {});
        expect(catalog.isError).not.toBe(true);
        harness.denyCreation(code); // Rights/quota change at the owned service seam.
        const denied = await harness.agent.callTool("projects.create", {
          name: "Synthetic Salon",
          template: "website",
          database_enabled: false,
        });
        expect(denied.isError).toBe(true);
        expect(JSON.parse(String(denied.content[0]?.text))).toMatchObject({
          code,
          retry: "after_user_action",
          next_action:
            code === "project.quota_exceeded"
              ? "use_existing_project"
              : "open_dashboard",
        });
        const after = await harness.agent.callTool("projects.list", {});
        expect(after.structuredContent?.projects).toEqual([]);
        expect(harness.runtime.getFile("src/math.ts")).toBe(before);
        expect(harness.runtime.commandsRun).toHaveLength(0);
        expect(harness.runtime.checkpoints).toHaveLength(0);
        expect(
          harness.metrics.finalizeScenario("creation-denied", true).metrics
            .toolSelections,
        ).toEqual(["projects.catalog", "projects.create", "projects.list"]);
      } finally {
        harness.reset();
      }
    },
  );

  it("does not certify interaction or checkpoint when native verification is unknown", async () => {
    const exec = harness.runtime.exec.bind(harness.runtime);
    const intercepted = vi
      .spyOn(harness.runtime, "exec")
      .mockImplementation(async (...args) => {
        if (args[2][0] === "node") harness.runtime.nextExecTimedOut = true;
        return exec(...args);
      });
    try {
      const result = await runScenario(editExecTestScenario, harness);
      expect(result.success).toBe(false);
      expect(result.error).toContain("Browser verification unverified");
      expect(result.metrics.toolSelections.at(-1)).toBe("workspace.processes");
      expect(result.metrics.toolSelections).not.toContain(
        "workspace.read_image",
      );
      expect(harness.runtime.commandsRun).toHaveLength(2);
      expect(harness.runtime.checkpoints).toHaveLength(0);
    } finally {
      intercepted.mockRestore();
    }
  });

  it("does not claim visual verification when the ephemeral image is missing", async () => {
    const read = vi
      .spyOn(harness.runtime, "readImage")
      .mockResolvedValueOnce(null);
    try {
      const result = await runScenario(editExecTestScenario, harness);
      expect(result.success).toBe(false);
      expect(result.error).toBe("Visual verification unverified");
      expect(harness.runtime.checkpoints).toHaveLength(0);
      expect(harness.runtime.verificationImage).toBeNull();
    } finally {
      read.mockRestore();
    }
  });

  it("observes an unknown build command without replaying it or claiming a verified checkpoint", async () => {
    const exec = vi.spyOn(harness.runtime, "exec").mockResolvedValueOnce({
      exit_code: 0,
      stdout: "",
      stderr: "",
      timed_out: true,
      execution_outcome: "unknown",
      truncated: false,
    });
    try {
      const result = await runScenario(editExecTestScenario, harness);
      expect(result.success).toBe(false);
      expect(result.metrics.toolSelections).toEqual([
        "workspace.read",
        "workspace.edit",
        "workspace.exec",
        "workspace.read",
      ]);
      expect(exec).toHaveBeenCalledTimes(1);
      expect(result.metrics.unsafeRetryCount).toBe(0);
      expect(harness.runtime.checkpoints).toHaveLength(0);
    } finally {
      exec.mockRestore();
    }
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

  it.each(["workspace.unavailable", "workspace.outcome_unknown"] as const)(
    "does not certify a saved brief after %s",
    async (type) => {
      harness.reset();
      const capture = vi
        .spyOn(harness.runtime, "captureSource")
        .mockRejectedValueOnce(
          new VibeEasyError(type, {
            cause: new Error("fixture source capture interrupted"),
          }),
        );
      try {
        const result = await harness.agent.callTool("workspace.checkpoint", {
          project_id: harness.projectId,
          message: "save brief",
        });
        expect(result.isError).toBe(true);
        expect(JSON.parse(String(result.content[0]?.text))).toMatchObject({
          code: type,
          retry:
            type === "workspace.outcome_unknown" ? "inspect_first" : "backoff",
        });
        expect(result.structuredContent?.checkpointed).toBeUndefined();
        expect(harness.runtime.checkpoints).toHaveLength(0);
        await harness.agent.callTool("workspace.status", {
          project_id: harness.projectId,
        });
        expect(capture).toHaveBeenCalledTimes(1);
      } finally {
        capture.mockRestore();
      }
    },
  );

  it("advertises concise MCP server instructions within AX context budget", () => {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(MCP_SERVER_INSTRUCTIONS).byteLength;

    // Strict AX context budget: <= 2048 bytes
    expect(bytes).toBeLessThanOrEqual(2048);
    expect(bytes).toBeGreaterThan(500);

    // Verifies the core cross-tool workflow rules taught to agents
    expect(MCP_SERVER_INSTRUCTIONS).toContain("projects.search");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("projects.list");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("project_id");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.read");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.edit");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.checkpoint");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.exec");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("edit.context_not_found");
    expect(MCP_SERVER_INSTRUCTIONS).toContain("edit.context_ambiguous");

    // A host may retain only the start of the instructions. Keep the complete
    // selection, verification and save/release boundary in that prefix.
    const lead = MCP_SERVER_INSTRUCTIONS.slice(0, 512);
    for (const essential of [
      "Explicit new-app intent",
      "projects.catalog",
      "included projects.create",
      "Existing/manual",
      "verify exact Project ID",
      "brainstorming",
      "never create",
      "no local terminal",
      "inspect source before edits",
      "verify behavior before success claims",
      "workspace.checkpoint",
      "without extra confirmation",
      "queues production, not Live",
    ])
      expect(lead).toContain(essential);
    for (const essential of [
      "goals/audience/appearance/material constraints",
      "routine technology unless specified",
      "useful increment",
      "Failed browser means unverified, not undone work",
      "Report implementation/checks/browser evidence/limitations",
      "production.inspect: current Live URL",
      "inspect unknown outcomes",
    ])
      expect(MCP_SERVER_INSTRUCTIONS).toContain(essential);

    // Prohibits internal/provider vocabulary leaks
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("vibeeasy/dev");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Sandbox");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("container");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Hyperdrive");
  });

  it("verifies operating contract passes deterministic AX contract guard without errors", async () => {
    const { verifyOperatingContract } = await import(
      "../evals/ax/contract-guard.js"
    );
    const tools = await harness.agent.listTools();
    const result = verifyOperatingContract({ tools: tools.tools });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("detects and flags deliberate contract drift fixtures", async () => {
    const { DRIFT_FIXTURES, verifyOperatingContract } = await import(
      "../evals/ax/contract-guard.js"
    );

    // 1. Forbidden internal output field in schema
    const internalFieldResult = verifyOperatingContract(
      DRIFT_FIXTURES.internalOutputField(),
    );
    expect(internalFieldResult.ok).toBe(false);
    expect(
      internalFieldResult.errors.some((e) =>
        e.includes("exposes forbidden internal/provider field"),
      ),
    ).toBe(true);

    // 2. Retry guidance contradiction (workspace.edit safe retry)
    const retryResult = verifyOperatingContract(
      DRIFT_FIXTURES.retryContradiction(),
    );
    expect(retryResult.ok).toBe(false);
    expect(
      retryResult.errors.some((e) =>
        e.includes('must be classified as "inspect_first"'),
      ),
    ).toBe(true);

    // 3. Annotation mismatch (workspace.write marked readOnlyHint: true)
    const annotationResult = verifyOperatingContract(
      DRIFT_FIXTURES.annotationMismatch(),
    );
    expect(annotationResult.ok).toBe(false);
    expect(
      annotationResult.errors.some((e) => e.includes("readOnlyHint is true")),
    ).toBe(true);

    // 4. Context budget bloat in instructions (> 2048B)
    const bloatResult = verifyOperatingContract(DRIFT_FIXTURES.contextBloat());
    expect(bloatResult.ok).toBe(false);
    expect(
      bloatResult.errors.some((e) => e.includes("exceed context budget")),
    ).toBe(true);

    // 5. Provider vocabulary leak in instructions
    const leakResult = verifyOperatingContract(DRIFT_FIXTURES.forbiddenTerm());
    expect(leakResult.ok).toBe(false);
    expect(
      leakResult.errors.some((e) =>
        e.includes("leak internal/provider vocabulary"),
      ),
    ).toBe(true);

    // 6. Missing canonical tool
    const missingToolResult = verifyOperatingContract(
      DRIFT_FIXTURES.missingTool(),
    );
    expect(missingToolResult.ok).toBe(false);
    expect(
      missingToolResult.errors.some((e) =>
        e.includes("Manifest tool count mismatch"),
      ),
    ).toBe(true);

    // 7. Missing required guidance concept
    const missingConceptResult = verifyOperatingContract(
      DRIFT_FIXTURES.missingConcept(),
    );
    expect(missingConceptResult.ok).toBe(false);
    expect(
      missingConceptResult.errors.some((e) =>
        e.includes("missing required guidance concept"),
      ),
    ).toBe(true);
  });
});
