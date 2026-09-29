import type {
  CodeDiagnosticsResult,
  CodeLocationsResult,
  CodeOutlineResult,
} from "@vibeeasy/contracts";
import type { WorkspaceSource } from "./runtime.js";

/** Disposable, IDE-owned semantic capability; provider protocol stays behind it. */
export interface CodeIntelligenceRuntime {
  diagnostics(
    projectId: string,
    source: WorkspaceSource,
    scope: "changed" | "workspace",
    sourceGeneration: number,
    limit: number,
  ): Promise<CodeDiagnosticsResult>;
  outline(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    sourceGeneration: number,
  ): Promise<CodeOutlineResult>;
  definition(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
    sourceGeneration: number,
  ): Promise<CodeLocationsResult>;
  references(
    projectId: string,
    source: WorkspaceSource,
    path: string,
    line: number,
    character: number,
    sourceGeneration: number,
  ): Promise<CodeLocationsResult>;
}
