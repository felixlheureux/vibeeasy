import { WorkerEntrypoint } from "cloudflare:workers";
import type { Env } from "../env.js";
import type { WorkspaceComputeControl } from "../ide/runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

const canonicalInternalAppId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function assertInternalAppId(appId: string): void {
  if (!canonicalInternalAppId.test(appId)) {
    throw new TypeError("Invalid internal app ID");
  }
}

/** Named RPC entrypoint. It has no HTTP route and is reachable only by binding. */
export class WorkspaceOperations extends WorkerEntrypoint<Env> {
  async destroyWorkspaceCompute(appId: string): Promise<{ destroyed: true }> {
    assertInternalAppId(appId);
    const control: WorkspaceComputeControl =
      new CloudflareWorkspaceComputeControl(this.env);
    await control.destroy(appId);
    return { destroyed: true };
  }
}
