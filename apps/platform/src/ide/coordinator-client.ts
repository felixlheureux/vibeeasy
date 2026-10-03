import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";

/** Hold one project's lease until the complete Sandbox operation has settled. */
export async function withProjectLease<T>(
  coordinator: Env["PROJECT_COORDINATOR"],
  projectId: string,
  action: (lease: SourceGenerationLease) => Promise<T>,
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

  let uncertain = false;
  try {
    const requireGeneration = (generation: number | null): number => {
      if (generation === null)
        throw new VibeEasyError("workspace.unavailable", {
          cause: new Error("project_lease_expired"),
        });
      return generation;
    };
    const result = await action({
      current: async () =>
        requireGeneration(await stub.sourceGeneration(lease.token)),
      advance: async () =>
        requireGeneration(await stub.advanceSourceGeneration(lease.token)),
    });
    uncertain =
      typeof result === "object" &&
      result !== null &&
      "execution_outcome" in result &&
      result.execution_outcome === "unknown";
    return result;
  } catch (error) {
    // A failed RPC can leave admitted work alive. Stop heartbeats, but retain
    // ownership until the established expiry/recycle fence settles compute.
    uncertain =
      !(error instanceof VibeEasyError) ||
      error.definition.retry === "inspect_first";
    throw error;
  } finally {
    clearInterval(heartbeatInterval);
    if (!uncertain) await stub.release(lease.token).catch(() => {});
  }
}

export interface SourceGenerationLease {
  current(): Promise<number>;
  advance(): Promise<number>;
}

export function createWorkspaceCoordinator(
  coordinatorNamespace?: Env["PROJECT_COORDINATOR"],
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
) {
  return {
    withProjectLease: <T>(
      projectId: string,
      action: (lease: SourceGenerationLease) => Promise<T>,
    ): Promise<T> => {
      if (!coordinatorNamespace) {
        const unavailable = async (): Promise<number> => {
          throw new VibeEasyError("workspace.unavailable", {
            cause: new Error("project_coordinator_missing"),
          });
        };
        return action({ current: unavailable, advance: unavailable });
      }
      return withProjectLease(coordinatorNamespace, projectId, action, timing);
    },
  };
}
