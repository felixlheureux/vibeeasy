import type { CodeOutlineResult } from "@vibeeasy/contracts";
import type { WorkspaceSource } from "./runtime.js";

/** Disposable, IDE-owned semantic capability; provider protocol stays behind it. */
export interface CodeIntelligenceRuntime {
  outline(
    projectId: string,
    source: WorkspaceSource,
    path: string,
  ): Promise<CodeOutlineResult>;
}
