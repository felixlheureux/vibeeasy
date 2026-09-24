import type { Env } from "../env.js";

/** Hold one app's lease until the complete Sandbox operation has settled. */
export async function withAppLease<T>(
  coordinator: Env["APP_COORDINATOR"],
  appId: string,
  action: () => Promise<T>,
): Promise<T> {
  const stub = coordinator.get(coordinator.idFromName(appId));
  const ticket = crypto.randomUUID();
  let lease = await stub.acquire(ticket);
  while (lease.status === "waiting" || lease.status === "recycle_pending") {
    const delay = lease.retryAfterMs;
    await new Promise((resolve) => setTimeout(resolve, delay));
    lease = await stub.acquire(ticket);
  }

  const heartbeatInterval = setInterval(() => {
    stub.heartbeat(lease.token).catch(() => {});
  }, 30_000);

  try {
    return await action();
  } finally {
    clearInterval(heartbeatInterval);
    await stub.release(lease.token).catch(() => {});
  }
}

export function createWorkspaceCoordinator(
  coordinatorNamespace?: Env["APP_COORDINATOR"],
) {
  return {
    withAppLease: <T>(appId: string, action: () => Promise<T>): Promise<T> => {
      if (!coordinatorNamespace) {
        return action();
      }
      return withAppLease(coordinatorNamespace, appId, action);
    },
  };
}
