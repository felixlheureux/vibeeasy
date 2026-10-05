import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { ownershipLost } from "../ide/project-operation.js";

export interface BrowserSessionRecord {
  sessionId: string;
  origin: string;
  generation: string;
}

export interface BrowserSessionLease {
  get(): Promise<BrowserSessionRecord | null>;
  put(record: BrowserSessionRecord): Promise<void>;
  clear(generation: string): Promise<void>;
  startObserver(generation: string): Promise<boolean>;
  inspect(
    generation: string,
    cursor: string | undefined,
    maxEvents: number,
  ): Promise<import("./observer.js").BrowserObservation | null>;
}

export interface BrowserSessionCoordinator {
  withBrowserLease<T>(
    projectId: string,
    action: (lease: BrowserSessionLease) => Promise<T>,
  ): Promise<T>;
}

export function createBrowserSessionCoordinator(
  coordinator: Env["PROJECT_COORDINATOR"],
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
): BrowserSessionCoordinator {
  return {
    async withBrowserLease<T>(
      projectId: string,
      action: (lease: BrowserSessionLease) => Promise<T>,
    ): Promise<T> {
      const stub = coordinator.get(coordinator.idFromName(projectId));
      const ticket = crypto.randomUUID();
      const queueEpoch = await stub.queueEpoch();
      let acquired = await stub.acquire(ticket, queueEpoch);
      while (
        acquired.status === "waiting" ||
        acquired.status === "recycle_pending"
      ) {
        const delay = acquired.retryAfterMs;
        await new Promise((resolve) => setTimeout(resolve, delay));
        acquired = await stub.acquire(ticket, queueEpoch);
      }
      if (
        acquired.status === "effects_pending" ||
        acquired.status === "cancelled"
      )
        throw ownershipLost();
      const token = acquired.token;
      const heartbeat = setInterval(() => {
        stub.heartbeat(token).catch(() => {});
      }, timing.clientHeartbeatIntervalMs);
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
          startObserver: (generation) =>
            stub.startBrowserObserver(token, generation),
          inspect: (generation, cursor, maxEvents) =>
            stub.inspectBrowser(token, generation, cursor, maxEvents),
        });
      } finally {
        clearInterval(heartbeat);
        await stub.release(token).catch(() => {});
      }
    },
  };
}
