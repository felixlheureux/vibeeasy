import { formatProjectId, parseProjectId } from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import type { ComputeDestruction } from "./project-sandbox.js";

export function assertInternalProjectId(projectId: string): void {
  try {
    if (parseProjectId(formatProjectId(projectId)) === projectId) return;
  } catch {
    // Normalize malformed/noncanonical internal selectors at this boundary.
  }
  throw new TypeError("Invalid internal Project ID");
}

/** Resolve per operation, including after an RPC failure. Never cache stubs. */
export function getProjectSandbox(env: Env, projectId: string) {
  if (!env.PROJECT_SANDBOX)
    throw new Error("PROJECT_SANDBOX binding is missing");
  assertInternalProjectId(projectId);
  return env.PROJECT_SANDBOX.getByName(projectId);
}

export class CloudflareWorkspaceComputeControl {
  constructor(private readonly env: Env) {}

  async destroy(projectId: string, reason: ComputeDestruction): Promise<void> {
    await getProjectSandbox(this.env, projectId).destroyCompute(reason);
  }
}

export type ProjectSandboxStub = ReturnType<typeof getProjectSandbox>;
