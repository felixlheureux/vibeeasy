import { AsyncLocalStorage } from "node:async_hooks";
import { VibeEasyError } from "../errors.js";

export type ProjectEffectKind = "compute" | "durable";
export interface ProjectOperation {
  readonly projectId: string;
  readonly token: string;
  readonly signal: AbortSignal;
  effect<T>(
    kind: ProjectEffectKind,
    action: () => Promise<T>,
    inspectCommitted?: () => Promise<{ value: T } | null>,
  ): Promise<T>;
}

// Invocation-local control data, never inferred from guest files or results.
export const projectOperations = new AsyncLocalStorage<ProjectOperation>();

export function ownershipLost(cause?: unknown): VibeEasyError {
  return new VibeEasyError("workspace.outcome_unknown", {
    cause: cause ?? new Error("project_operation_ownership_lost"),
  });
}

export function requireProjectOperation(projectId: string): ProjectOperation {
  const operation = projectOperations.getStore();
  if (!operation || operation.projectId !== projectId) throw ownershipLost();
  if (operation.signal.aborted) throw operation.signal.reason;
  return operation;
}
