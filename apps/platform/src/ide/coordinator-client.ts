import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";

/** Hold one project's lease until the complete Sandbox operation has settled. */
export async function withProjectLease<T>(
  coordinator: Env["PROJECT_COORDINATOR"],
  projectId: string,
  action: () => Promise<T>,
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
): Promise<T> {
  const stub = coordinator.get(coordinator.idFromName(projectId));
  const ticket = crypto.randomUUID();
  let lease = await stub.acquire(ticket);
  while (lease.status === "waiting" || lease.status === "recycle_pending") {
    const delay = lease.retryAfterMs;
    await new Promise((resolve) => setTimeout(resolve, delay));
    lease = await stub.acquire(ticket);
  }

  const heartbeatInterval = setInterval(() => {
    stub.heartbeat(lease.token).catch(() => {});
  }, timing.clientHeartbeatIntervalMs);

  try {
    return await action();
  } finally {
    clearInterval(heartbeatInterval);
    await stub.release(lease.token).catch(() => {});
  }
}

export function createWorkspaceCoordinator(
  coordinatorNamespace?: Env["PROJECT_COORDINATOR"],
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
) {
  return {
    withProjectLease: <T>(
      projectId: string,
      action: () => Promise<T>,
    ): Promise<T> => {
      if (!coordinatorNamespace) {
        return action();
      }
      return withProjectLease(coordinatorNamespace, projectId, action, timing);
    },
  };
}
