import type { Env } from "../env.js";

export interface BrowserSessionRecord {
  sessionId: string;
  origin: string;
  generation: string;
}

export interface BrowserSessionLease {
  get(): Promise<BrowserSessionRecord | null>;
  put(record: BrowserSessionRecord): Promise<void>;
  clear(generation: string): Promise<void>;
}

export interface BrowserSessionCoordinator {
  withBrowserLease<T>(
    projectId: string,
    action: (lease: BrowserSessionLease) => Promise<T>,
  ): Promise<T>;
}

export function createBrowserSessionCoordinator(
  coordinator: Env["PROJECT_COORDINATOR"],
): BrowserSessionCoordinator {
  return {
    async withBrowserLease<T>(
      projectId: string,
      action: (lease: BrowserSessionLease) => Promise<T>,
    ): Promise<T> {
      const stub = coordinator.get(coordinator.idFromName(projectId));
      const ticket = crypto.randomUUID();
      let acquired = await stub.acquire(ticket);
      while (
        acquired.status === "waiting" ||
        acquired.status === "recycle_pending"
      ) {
        const delay = acquired.retryAfterMs;
        await new Promise((resolve) => setTimeout(resolve, delay));
        acquired = await stub.acquire(ticket);
      }
      const token = acquired.token;
      const heartbeat = setInterval(() => {
        stub.heartbeat(token).catch(() => {});
      }, 30_000);
      try {
        return await action({
          get: () => stub.getBrowserSession(token),
          put: async (record) => {
            if (!(await stub.putBrowserSession(token, record)))
              throw new Error("Project lease expired");
          },
          clear: async (generation) => {
            if (!(await stub.clearBrowserSession(token, generation)))
              throw new Error("Project lease expired");
          },
        });
      } finally {
        clearInterval(heartbeat);
        await stub.release(token).catch(() => {});
      }
    },
  };
}
