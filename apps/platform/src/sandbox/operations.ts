import { WorkerEntrypoint } from "cloudflare:workers";
import type { Env } from "../env.js";
import type { IdleRetirementOutcome } from "./native-io.js";
import type { ComputeDestruction } from "./project-sandbox.js";
import {
  assertInternalProjectId,
  CloudflareWorkspaceComputeControl,
} from "./runtime.js";

export { assertInternalProjectId };

/** Named RPC entrypoint. It has no HTTP route and is reachable only by binding. */
export class WorkspaceOperations extends WorkerEntrypoint<Env> {
  async retireWorkspaceCompute(
    projectId: string,
    token: string,
    intentId: string,
  ): Promise<IdleRetirementOutcome> {
    assertInternalProjectId(projectId);
    return new CloudflareWorkspaceComputeControl(this.env).retire(
      projectId,
      token,
      intentId,
    );
  }

  async destroyWorkspaceCompute(
    projectId: string,
    reason: ComputeDestruction,
  ): Promise<{ destroyed: true }> {
    assertInternalProjectId(projectId);
    const control = new CloudflareWorkspaceComputeControl(this.env);
    await control.destroy(projectId, reason);
    return { destroyed: true };
  }
}
