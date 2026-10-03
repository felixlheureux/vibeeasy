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
  const token = lease.token;

  const heartbeatInterval = setInterval(async () => {
    try {
      await stub.heartbeat(token);
    } catch {}
  }, timing.clientHeartbeatIntervalMs);

  let uncertain = false;
  // Local to this invocation: neither error codes nor guest-returned metadata
  // establish whether admitted work has settled.
  let settledFailure: { error: unknown } | undefined;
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
        requireGeneration(await stub.sourceGeneration(token)),
      advance: async () =>
        requireGeneration(await stub.advanceSourceGeneration(token)),
      rejectSettled: (error) => {
        settledFailure = { error };
        throw error;
      },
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
    uncertain = !settledFailure || settledFailure.error !== error;
    throw error;
  } finally {
    clearInterval(heartbeatInterval);
    if (!uncertain) {
      try {
        await stub.release(token);
      } catch {}
    }
  }
}

export interface SourceGenerationLease {
  current(): Promise<number>;
  advance(): Promise<number>;
  /** Reject only when the owner proves no admitted work remains unresolved. */
  rejectSettled(error: unknown): never;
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
        return action({
          current: unavailable,
          advance: unavailable,
          rejectSettled: (error) => {
            throw error;
          },
        });
      }
      return withProjectLease(coordinatorNamespace, projectId, action, timing);
    },
  };
}
