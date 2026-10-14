import { DEFAULT_RUNTIME_CONFIG, type RuntimeConfig } from "@vibeeasy/config";
import type { Env } from "../env.js";
import { enrichError, getDiagnosticContext, VibeEasyError } from "../errors.js";
import { captureNativeOrigin } from "../sandbox/native-error.js";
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
  diagnosticEnvironment: Partial<
    Pick<Env, "VIBEEASY_ENVIRONMENT" | "VIBEEASY_RELEASE">
  > = {},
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
  let heartbeatPending: Promise<void> | undefined;
  let revokePending: Promise<void> | undefined;
  const closureErrors: unknown[] = [];
  const retain = (error: unknown, phase: string) => {
    closureErrors.push(enrichError(error, { phase }));
  };
  let closed = false;
  let ordinarySuccess = false;
  let checkpointSaved = false;
  let primaryError: unknown;
  let failed = false;
  let result!: T;
  let completed = false;
  const completionUnknown = (cause?: unknown) =>
    checkpointSaved
      ? new VibeEasyError("workspace.checkpoint_completion_unknown", {
          cause:
            cause ??
            controller.signal.reason ??
            new Error("project_lease_completion_unconfirmed"),
        })
      : ownershipLost(cause ?? controller.signal.reason);
  const loseOwnership = (cause?: unknown) => {
    if (closed || controller.signal.aborted) return;
    controller.abort(ownershipLost(cause));
    // A fresh connection retains the same token, never reacquires ownership.
    revokePending = Promise.resolve()
      .then(() => fresh().revoke(token))
      .then(
        () => {},
        (error: unknown) => retain(error, "lease_revoke"),
      );
  };
  const heartbeatInterval = setInterval(() => {
    if (closed || heartbeatPending || controller.signal.aborted) return;
    heartbeatPending = (async () => {
      try {
        if (!(await fresh().heartbeat(token)))
          loseOwnership(
            enrichError(new Error("project_heartbeat_ownership_rejected"), {
              phase: "lease_heartbeat_rejected",
            }),
          );
      } catch (error) {
        if (closed) retain(error, "lease_heartbeat_after_action");
        else loseOwnership(enrichError(error, { phase: "lease_heartbeat" }));
      } finally {
        heartbeatPending = undefined;
      }
    })();
  }, timing.clientHeartbeatIntervalMs);

  const requireOwnership = () => {
    if (controller.signal.aborted) throw controller.signal.reason;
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
        throw controller.signal.reason;
      }
      // Admission stays durable while this caller awaits. A replacement cannot
      // pass this callback, even if this Worker pauses or its heartbeat fails.
      try {
        requireOwnership();
      } catch (error) {
        try {
          await fresh().settleEffect(token, id, false);
        } catch (settlement) {
          retain(settlement, "lease_effect_settlement");
        }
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
        } catch (inspection) {
          retain(inspection, "lease_effect_inspection");
        }
        if (!committed) {
          unresolvedEffect = true;
          throw error;
        }
        result = committed.value;
      }
      // Rejection/transport loss does not establish durable provider settlement.
      // Retain admission for authoritative reconciliation rather than expiry.
      try {
        await fresh().settleEffect(token, id, false);
      } catch (error) {
        throw enrichError(error, { phase: "lease_effect_settlement" });
      }
      return result;
    },
  };

  try {
    const requireGeneration = (generation: number | null): number => {
      if (generation === null) {
        loseOwnership();
        throw controller.signal.reason;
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
        if (checkpointSaved) throw completionUnknown(error);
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
    await heartbeatPending;
    await revokePending;
    if (
      failed &&
      controller.signal.aborted &&
      primaryError !== controller.signal.reason
    )
      closureErrors.unshift(controller.signal.reason);
    // One release attempt; only exact owner evidence reconciles a lost reply.
    try {
      completed = await fresh().release(token, lease.epoch);
    } catch (error) {
      retain(error, "lease_release");
    }
    if (!completed) {
      try {
        completed = await fresh().completion(token, lease.epoch);
      } catch (error) {
        retain(error, "lease_completion_inspection");
      }
    }
    if (!completed) {
      enrichError(primaryError, {
        reconciliation_status: "lease_completion_unknown",
      });
    }
  }
  // Preserve the primary application error and historically unknown command.
  const withClosureEvidence = (primary: unknown): unknown => {
    if (!closureErrors.length) return primary;
    const combined = new AggregateError(
      [primary, ...closureErrors],
      "project_lease_closure_failed",
      { cause: primary },
    );
    // Retain public semantics without relying on AggregateError normalization.
    if (primary instanceof VibeEasyError)
      Object.assign(combined, {
        code: primary.code,
        safeDetails: primary.safeDetails,
        definition: primary.definition,
      });
    return enrichError(combined, getDiagnosticContext(primary) ?? {});
  };
  if (failed) throw withClosureEvidence(primaryError);
  if (ordinarySuccess && !completed)
    throw withClosureEvidence(completionUnknown());
  if (closureErrors.length) {
    // A reconciled success or historical unknown result bypasses terminal error
    // capture. Keep observation evidence console-only, without changing results.
    captureNativeOrigin(
      enrichError(
        new AggregateError(closureErrors, "project_lease_observation_failed"),
        {
          phase: completed
            ? "lease_completion_reconciled"
            : "lease_completion_unknown",
        },
      ),
      diagnosticEnvironment,
      projectId,
      "lease_completion",
    );
  }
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
  diagnosticEnvironment: Partial<
    Pick<Env, "VIBEEASY_ENVIRONMENT" | "VIBEEASY_RELEASE">
  > = {},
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
        diagnosticEnvironment,
      );
    },
  };
}
