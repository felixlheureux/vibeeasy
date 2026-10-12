import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { enrichError, VibeEasyError } from "../errors.js";
import { acquireProjectLease } from "./lease-admission.js";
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
  admissionSignal?: AbortSignal,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
): Promise<T> {
  const fresh = () => coordinator.get(coordinator.idFromName(projectId));
  const lease = await acquireProjectLease(
    coordinator,
    projectId,
    timing,
    admissionSignal,
    retainAdmissionCleanup,
  );
  const token = lease.token;

  const controller = new AbortController();
  let unresolvedEffect = false;
  let heartbeatPending = false;
  let closed = false;
  let ordinarySuccess = false;
  let checkpointSaved = false;
  let primaryError: unknown;
  let failed = false;
  let result!: T;
  let completed = false;
  const completionUnknown = () =>
    checkpointSaved
      ? new VibeEasyError("workspace.checkpoint_completion_unknown", {
          cause: new Error("project_lease_completion_unconfirmed"),
        })
      : ownershipLost();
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
      if (!(await fresh().admitEffect(token, id, kind, false))) {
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

  try {
    const requireGeneration = (generation: number | null): number => {
      if (generation === null) {
        loseOwnership();
        throw ownershipLost();
      }
      return generation;
    };
    result = await projectOperations.run(operation, () =>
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
        recordFinalizedCheckpoint: () => {
          checkpointSaved = true;
        },
        rejectSettled: (error) => {
          throw error;
        },
      }),
    );
    const unknownExecution =
      typeof result === "object" &&
      result !== null &&
      "execution_outcome" in result &&
      result.execution_outcome === "unknown";
    if (!unknownExecution) {
      try {
        if (unresolvedEffect) throw ownershipLost();
        requireOwnership();
        requireGeneration(await fresh().sourceGeneration(token));
      } catch (error) {
        if (checkpointSaved) throw completionUnknown();
        throw error;
      }
      ordinarySuccess = true;
    }
  } catch (error) {
    primaryError = error;
    failed = true;
  } finally {
    closed = true;
    clearInterval(heartbeatInterval);
    // One release attempt; only exact owner evidence reconciles a lost reply.
    try {
      completed = await fresh().release(token, lease.epoch);
    } catch {}
    if (!completed) {
      try {
        completed = await fresh().completion(token, lease.epoch);
      } catch {}
    }
    if (!completed) {
      enrichError(primaryError, {
        reconciliation_status: "lease_completion_unknown",
      });
    }
  }
  // Preserve the primary application error and historically unknown command.
  if (failed) throw primaryError;
  if (ordinarySuccess && !completed) throw completionUnknown();
  return result;
}

export interface SourceGenerationLease {
  readonly signal: AbortSignal;
  effect: ProjectOperation["effect"];
  current(): Promise<number>;
  advance(): Promise<number>;
  /** Trusted checkpoint owner only, after authoritative durable finalization. */
  recordFinalizedCheckpoint?(): void;
  /** Compatibility helper; durable coordinator state still decides release. */
  rejectSettled(error: unknown): never;
}

export function createWorkspaceCoordinator(
  coordinatorNamespace?: Env["PROJECT_COORDINATOR"],
  timing: RuntimeConfig["coordinator"] = DEFAULT_RUNTIME_CONFIG.coordinator,
  admissionSignal?: AbortSignal,
  retainAdmissionCleanup?: (pending: Promise<void>) => void,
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
      return withProjectLease(
        coordinatorNamespace,
        projectId,
        action,
        timing,
        admissionSignal,
        retainAdmissionCleanup,
      );
    },
  };
}
