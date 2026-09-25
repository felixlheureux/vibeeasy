import { WorkerEntrypoint } from "cloudflare:workers";
import type { Env } from "../env.js";
import type { WorkspaceComputeControl } from "../ide/runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

const canonicalInternalProjectId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function assertInternalProjectId(projectId: string): void {
  if (!canonicalInternalProjectId.test(projectId)) {
    throw new TypeError("Invalid internal project ID");
  }
}

/** Named RPC entrypoint. It has no HTTP route and is reachable only by binding. */
export class WorkspaceOperations extends WorkerEntrypoint<Env> {
  async destroyWorkspaceCompute(
    projectId: string,
  ): Promise<{ destroyed: true }> {
    assertInternalProjectId(projectId);
    const control: WorkspaceComputeControl =
      new CloudflareWorkspaceComputeControl(this.env);
    await control.destroy(projectId);
    return { destroyed: true };
  }
}
