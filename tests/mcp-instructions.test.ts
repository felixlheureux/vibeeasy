import { describe, expect, it } from "vitest";
import { MCP_SERVER_INSTRUCTIONS } from "../apps/platform/src/mcp/instructions.js";
import {
  DRIFT_FIXTURES,
  verifyOperatingContract,
} from "../evals/ax/contract-guard.js";

// Pure content and guard proof: selecting this file needs no PostgreSQL or MCP client.
describe("MCP instruction and operating contract content", () => {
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
    expect(MCP_SERVER_INSTRUCTIONS).toContain("workspace.write");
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
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("main branch");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Sandbox");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("container");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Hyperdrive");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("Workers for Platforms");
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain("D1 database");
  });

  it("accepts the canonical operating contract", () => {
    const result = verifyOperatingContract();
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("detects and flags deliberate contract drift fixtures", () => {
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
