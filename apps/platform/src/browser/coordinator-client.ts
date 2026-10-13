import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { acquireProjectLease } from "../ide/lease-admission.js";

export interface BrowserSessionRecord {
  sessionId: string;
  origin: string;
  generation: string;
  readiness?: "opening" | "ready";
}

export interface BrowserSessionLease {
  get(): Promise<BrowserSessionRecord | null>;
  put(record: BrowserSessionRecord): Promise<void>;
  clear(generation: string): Promise<void>;
  startObserver(
    generation: string,
    initialNavigation?: boolean,
  ): Promise<boolean>;
  stopObserver(generation: string): Promise<boolean>;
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
  admissionSignal?: AbortSignal,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
): BrowserSessionCoordinator {
  return {
    async withBrowserLease<T>(
      projectId: string,
      action: (lease: BrowserSessionLease) => Promise<T>,
    ): Promise<T> {
      const stub = coordinator.get(coordinator.idFromName(projectId));
      const acquired = await acquireProjectLease(
        coordinator,
        projectId,
        timing,
        admissionSignal,
        retainAdmissionCleanup,
      );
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
          startObserver: (generation, initialNavigation) =>
            stub.startBrowserObserver(token, generation, initialNavigation),
          stopObserver: (generation) =>
            stub.stopBrowserObserver(token, generation),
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
