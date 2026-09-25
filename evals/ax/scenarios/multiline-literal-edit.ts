import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const multilineLiteralEditScenario: AxScenario = {
  name: "multiline-literal-edit",
  description:
    "Apply a multiline edit with literal $, backticks, template expressions, and regex syntax without substitution corruption",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics, runtime } = harness;

    try {
      // 1. Read target file
      const readResult = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 10,
      });

      if (readResult.isError) {
        return metrics.finalizeScenario("multiline-literal-edit", false, {
          error: "workspace.read failed",
        });
      }

      // 2. Perform multiline edit containing $, template expressions, and regex patterns
      const targetOld = `export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}`;

      const targetNew = `export function greet(name: string): string {
  // Format price with literal $ and regex pattern /\\$([0-9]+)/
  const template = \`Welcome, \${name}! Cost: $100 (token: $&, match: $')\`;
  return template;
}`;

      const editResult = await agent.callTool("workspace.edit", {
        project_id: projectId,
        path: "src/index.ts",
        old_text: targetOld,
        new_text: targetNew,
      });

      if (editResult.isError) {
        return metrics.finalizeScenario("multiline-literal-edit", false, {
          error: "workspace.edit failed",
        });
      }

      const structured = editResult.structuredContent as
        | { replacements?: number; changed?: boolean }
        | undefined;

      const fileContent = runtime.getFile("src/index.ts");

      // Verify exact literal strings are present without $& or $' substitution
      const hasLiteralDollarTokens =
        fileContent.includes("token: $&, match: $'") &&
        fileContent.includes("/\\$([0-9]+)/");

      const success =
        structured?.replacements === 1 &&
        structured?.changed === true &&
        hasLiteralDollarTokens;

      return metrics.finalizeScenario("multiline-literal-edit", success, {
        details: { literalPreserved: hasLiteralDollarTokens },
      });
    } catch (error) {
      return metrics.finalizeScenario("multiline-literal-edit", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
