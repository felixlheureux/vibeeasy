import type { AxHarness } from "../harness.js";
import type { AxScenario, AxScenarioResult } from "../types.js";

export const boundedReadPaginationScenario: AxScenario = {
  name: "bounded-read-pagination",
  description:
    "Read a file in bounded slices using start_line and limit pagination, reconstructing content",
  async run(harness: AxHarness): Promise<AxScenarioResult> {
    harness.reset();
    const { agent, projectId, metrics } = harness;

    try {
      // 1. Read first slice (lines 1-4)
      const slice1 = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: 1,
        limit: 4,
      });

      if (slice1.isError) {
        return metrics.finalizeScenario("bounded-read-pagination", false, {
          error: "First slice read failed",
        });
      }

      const struct1 = slice1.structuredContent as
        | {
            start_line?: number;
            end_line?: number;
            truncated?: boolean;
            total_lines?: number;
            content?: string;
          }
        | undefined;

      // 2. Read second slice (lines 5 onwards)
      const nextStart = (struct1?.end_line ?? 4) + 1;
      const slice2 = await agent.callTool("workspace.read", {
        project_id: projectId,
        path: "src/index.ts",
        start_line: nextStart,
        limit: 10,
      });

      if (slice2.isError) {
        return metrics.finalizeScenario("bounded-read-pagination", false, {
          error: "Second slice read failed",
        });
      }

      const struct2 = slice2.structuredContent as
        | {
            start_line?: number;
            end_line?: number;
            truncated?: boolean;
            total_lines?: number;
            content?: string;
          }
        | undefined;

      const success =
        struct1?.start_line === 1 &&
        struct1?.truncated === true &&
        struct2?.start_line === nextStart &&
        Boolean(struct1?.content?.includes("greet")) &&
        Boolean(struct2?.content?.includes("calculateTotal"));

      return metrics.finalizeScenario("bounded-read-pagination", success, {
        details: {
          slice1Lines: `${struct1?.start_line}-${struct1?.end_line}`,
          slice2Lines: `${struct2?.start_line}-${struct2?.end_line}`,
          totalLines: struct1?.total_lines,
        },
      });
    } catch (error) {
      return metrics.finalizeScenario("bounded-read-pagination", false, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },
};
