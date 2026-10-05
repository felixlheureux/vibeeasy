import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import {
  ownershipLost,
  type ProjectOperation,
  projectOperations,
} from "./project-operation.js";

/** Hold one project's lease until the complete Sandbox operation has settled. */
export async function withProjectLease<T>(
  coordinator: Env["PROJECT_COORDINATOR"],
  projectId: string,
  action: (lease: SourceGenerationLease) => Promise<T>,
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
): Promise<T> {
  const fresh = () => coordinator.get(coordinator.idFromName(projectId));
  const stub = fresh();
  const ticket = crypto.randomUUID();
  const queueEpoch = await stub.queueEpoch();
  let lease = await stub.acquire(ticket, queueEpoch);
  while (lease.status === "waiting" || lease.status === "recycle_pending") {
    const delay = lease.retryAfterMs;
    await new Promise((resolve) => setTimeout(resolve, delay));
    lease = await stub.acquire(ticket, queueEpoch);
  }
  if (lease.status === "effects_pending" || lease.status === "cancelled")
    throw ownershipLost();
  const token = lease.token;

  const controller = new AbortController();
  let unresolvedEffect = false;
  let heartbeatPending = false;
  let closed = false;
  const loseOwnership = () => {
    if (closed || controller.signal.aborted) return;
    controller.abort(ownershipLost());
    // A fresh connection retains the same token, never reacquires ownership.
    void fresh()
      .revoke(token)
      .catch(() => {});
  };
  const heartbeatInterval = setInterval(async () => {
    if (closed || heartbeatPending || controller.signal.aborted) return;
    heartbeatPending = true;
    try {
      if (!(await fresh().heartbeat(token))) loseOwnership();
    } catch {
      loseOwnership();
    } finally {
      heartbeatPending = false;
    }
  }, timing.clientHeartbeatIntervalMs);

  const requireOwnership = () => {
    if (controller.signal.aborted) throw ownershipLost();
  };
  const operation: ProjectOperation = {
    projectId,
    token,
    signal: controller.signal,
    async effect<T>(
      kind: "compute" | "durable",
      action: () => Promise<T>,
      inspectCommitted?: () => Promise<{ value: T } | null>,
    ) {
      requireOwnership();
      const id = crypto.randomUUID();
      if (!(await fresh().admitEffect(token, id, kind))) {
        loseOwnership();
        throw ownershipLost();
      }
      // Admission stays durable while this caller awaits. A replacement cannot
      // pass this callback, even if this Worker pauses or its heartbeat fails.
      try {
        requireOwnership();
      } catch (error) {
        await fresh().settleEffect(token, id, false);
        throw error;
      }
      let result: T;
      try {
        result = await action();
      } catch (error) {
        // Read-only authoritative observation can establish a lost committed
        // response while the original admission still excludes replacement.
        let committed: { value: T } | null | undefined;
        try {
          committed = await inspectCommitted?.();
        } catch {}
        if (!committed) {
          unresolvedEffect = true;
          throw error;
        }
        result = committed.value;
      }
      // Rejection/transport loss does not establish durable provider settlement.
      // Retain admission for authoritative reconciliation rather than expiry.
      await fresh().settleEffect(token, id, false);
      return result;
    },
  };

  let uncertain = false;
  // Local to this invocation: neither error codes nor guest-returned metadata
  // establish whether admitted work has settled.
  let settledFailure: { error: unknown } | undefined;
  try {
    const requireGeneration = (generation: number | null): number => {
      if (generation === null) {
        loseOwnership();
        throw ownershipLost();
      }
      return generation;
    };
    const result = await projectOperations.run(operation, () =>
      action({
        current: async () => {
          requireOwnership();
          return requireGeneration(await fresh().sourceGeneration(token));
        },
        advance: async () => {
          requireOwnership();
          return requireGeneration(
            await fresh().advanceSourceGeneration(token),
          );
        },
        signal: controller.signal,
        effect: operation.effect,
        rejectSettled: (error) => {
          settledFailure = { error };
          throw error;
        },
      }),
    );
    uncertain =
      typeof result === "object" &&
      result !== null &&
      "execution_outcome" in result &&
      result.execution_outcome === "unknown";
    if (!uncertain) {
      if (unresolvedEffect) throw ownershipLost();
      requireOwnership();
      requireGeneration(await fresh().sourceGeneration(token));
    }
    return result;
  } catch (error) {
    // A failed RPC can leave admitted work alive. Stop heartbeats, but retain
    // ownership until the established expiry/recycle fence settles compute.
    uncertain = !settledFailure || settledFailure.error !== error;
    throw error;
  } finally {
    closed = true;
    clearInterval(heartbeatInterval);
    if (!uncertain) {
      try {
        await fresh().release(token);
      } catch {}
    }
  }
}

export interface SourceGenerationLease {
  readonly signal: AbortSignal;
  effect: ProjectOperation["effect"];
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
        return Promise.reject(
          new VibeEasyError("workspace.unavailable", {
            cause: new Error("project_coordinator_missing"),
          }),
        );
      }
      return withProjectLease(coordinatorNamespace, projectId, action, timing);
    },
  };
}
