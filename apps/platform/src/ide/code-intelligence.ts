import type {
  CodeLocationsResult,
  CodeOutlineResult,
} from "@vibeeasy/contracts";
import type { WorkspaceSource } from "./runtime.js";

/** Disposable, IDE-owned semantic capability; provider protocol stays behind it. */
export interface CodeIntelligenceRuntime {
  outline(
    projectId: string,
    source: WorkspaceSource,
    path: string,
  ): Promise<CodeOutlineResult>;
  definition(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
  ): Promise<CodeLocationsResult>;
  references(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
  ): Promise<CodeLocationsResult>;
}
