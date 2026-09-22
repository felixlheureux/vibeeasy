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
  while (lease.status === "waiting") {
    const delay = lease.retryAfterMs;
    await new Promise((resolve) => setTimeout(resolve, delay));
    lease = await stub.acquire(ticket);
  }
  try {
    return await action();
  } finally {
    await stub.release(lease.token);
  }
}
