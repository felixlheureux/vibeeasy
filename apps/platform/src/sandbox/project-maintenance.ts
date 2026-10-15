import { DurableObject } from "cloudflare:workers";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { type Env, getRuntimeConfig } from "../env.js";
import { enrichError, projectPrivateError, VibeEasyError } from "../errors.js";
import { requestTelemetry } from "../observability.js";
import { receiveNativeFailure } from "./native-error.js";
import { assertInternalProjectId } from "./runtime.js";

type PendingCheckpoint = {
  intentId: string;
  targetEpoch: number;
  /** Retained legacy values allow inspection of previously persisted effects. */
  reason: "retirement" | "idle" | "max_age";
  retryAt: number;
  newerActivityAt: number | null;
  retire?: boolean;
  /** No quiescence on this delivery; preserve identity in case an earlier return was lost. */
  deferred?: boolean;
};
type Scheduling = {
  intentId: string;
  status: "waiting" | "in_flight" | "backoff" | "blocked";
  attempts: number;
  failures: number;
  reason?: string;
  nextAction?: "retry_pre_effect" | "inspect_exact_intent";
  firstFailure?: { errorId?: string; at: number; phase: string };
  lastFailure?: { errorId?: string; at: number; phase: string };
};
export type MaintenanceState = {
  scheduling?: Scheduling;

  activityEpoch: number;
  checkpointedEpoch: number;
  firstUncheckpointedAt: number | null;
  lastMutableActivityAt: number;
  pendingCheckpoint: PendingCheckpoint | null;
  /** Explicit activity only; resumed writers cannot postpone idle retirement. */
  lastActivityAt?: number;
  pendingRetirement?: {
    intentId: string;
    targetEpoch: number;
    retryAt: number;
  };
  /** A settled busy/deferred attempt must not be retried by an early alarm. */
  retirementRetryAt?: number;
  lastRetirement?: "retired" | "cold" | "busy" | "unknown";
};
const STATE_KEY = "maintenance";

/** Private Project-keyed scheduling state, separate from compute/lease alarms. */
export class ProjectMaintenance extends DurableObject<Env> {
  private projectId(): string {
    const id = this.ctx.id.name ?? "";
    assertInternalProjectId(id);
    return id;
  }

  private due(state: MaintenanceState): number | null {
    if (state.scheduling?.status === "blocked") return null;
    if (state.pendingCheckpoint)
      return Math.max(
        state.pendingCheckpoint.retryAt,
        state.pendingCheckpoint.deferred
          ? (state.lastActivityAt ?? state.lastMutableActivityAt) +
              getRuntimeConfig(this.env).maintenance.idleRetirementDelayMs
          : 0,
      );
    if (state.pendingRetirement) return state.pendingRetirement.retryAt;
    if (
      state.firstUncheckpointedAt === null &&
      (state.lastRetirement === "retired" || state.lastRetirement === "cold")
    )
      return null;
    return Math.max(
      (state.lastActivityAt ?? state.lastMutableActivityAt) +
        getRuntimeConfig(this.env).maintenance.idleRetirementDelayMs,
      state.retirementRetryAt ?? 0,
    );
  }

  /** Must complete durably before any potentially uncertain mutation. No caller timestamps. */
  async markMutableActivity(): Promise<void> {
    this.projectId();
    const now = Date.now();
    await this.ctx.storage.transaction(async (tx) => {
      const state = (await tx.get<MaintenanceState>(STATE_KEY)) ?? {
        activityEpoch: 0,
        checkpointedEpoch: 0,
        firstUncheckpointedAt: null,
        lastMutableActivityAt: now,
        pendingCheckpoint: null,
      };
      state.activityEpoch++;
      state.firstUncheckpointedAt ??= now;
      state.lastMutableActivityAt = now;
      state.lastActivityAt = now;
      state.lastRetirement = undefined;
      state.retirementRetryAt = undefined;
      if (state.pendingCheckpoint)
        state.pendingCheckpoint.newerActivityAt ??= now;
      await tx.put(STATE_KEY, state);
      const due = this.due(state);
      if (due !== null) await tx.setAlarm(due);
      else await tx.deleteAlarm();
    });
  }

  /** A verified checkpoint callback may cover only its durable captured target. */
  async coverIdleCheckpoint(intentId: string): Promise<boolean> {
    this.projectId();
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<MaintenanceState>(STATE_KEY);
      const pending = state?.pendingCheckpoint;
      if (
        !state ||
        !pending ||
        pending.intentId !== intentId ||
        !pending.retire
      )
        return false;
      state.checkpointedEpoch = Math.max(
        state.checkpointedEpoch,
        pending.targetEpoch,
      );
      if (
        state.activityEpoch !== pending.targetEpoch ||
        pending.newerActivityAt !== null
      ) {
        await tx.put(STATE_KEY, state);
        return false;
      }
      state.pendingRetirement ??= {
        intentId,
        targetEpoch: pending.targetEpoch,
        retryAt: pending.retryAt,
      };
      await tx.put(STATE_KEY, state);
      return true;
    });
  }

  /** Persist before restarting writers: ready-intent replay cannot retire an older saved state. */
  async deferIdleRetirement(intentId: string): Promise<void> {
    this.projectId();
    await this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<MaintenanceState>(STATE_KEY);
      if (state?.pendingCheckpoint?.intentId !== intentId) return;
      state.pendingCheckpoint.retire = false;
      state.pendingRetirement = undefined;
      await tx.put(STATE_KEY, state);
    });
  }

  async recordIdleRetirement(
    intentId: string,
    outcome: "retired" | "cold" | "busy" | "unknown",
  ): Promise<void> {
    this.projectId();
    await this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<MaintenanceState>(STATE_KEY);
      if (state?.pendingRetirement?.intentId !== intentId) return;
      state.lastRetirement = outcome;
      await tx.put(STATE_KEY, state);
    });
  }

  /** Read-only final permission; caller cannot choose an epoch or cutoff. */
  async retirementAllowed(intentId: string): Promise<boolean> {
    this.projectId();
    const state = await this.ctx.storage.get<MaintenanceState>(STATE_KEY);
    const pending = state?.pendingRetirement;
    return (
      !!state &&
      state.scheduling?.status !== "blocked" &&
      !!pending &&
      pending.intentId === intentId &&
      state.activityEpoch === pending.targetEpoch &&
      state.checkpointedEpoch >= pending.targetEpoch &&
      Date.now() >=
        (state.lastActivityAt ?? state.lastMutableActivityAt) +
          getRuntimeConfig(this.env).maintenance.idleRetirementDelayMs
    );
  }

  private admit(
    previous: Scheduling | undefined,
    intentId: string,
  ): Scheduling {
    return {
      intentId,
      failures: previous?.failures ?? 0,
      ...previous,
      status: "in_flight",
      attempts: (previous?.attempts ?? 0) + 1,
    };
  }

  async alarm(): Promise<void> {
    // Initialization is accountable too. No RPC may run before this transaction
    // durably records admission and its watchdog.
    const initialize = async () => {
      const projectId = this.projectId();
      const policy = getRuntimeConfig(this.env);
      const now = Date.now();
      const pending = await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<MaintenanceState>(STATE_KEY);
        if (!state) return null;
        const due = this.due(state);
        if (due === null) {
          await tx.deleteAlarm();
          return null;
        }
        if (due > now) {
          await tx.setAlarm(due);
          return null;
        }
        const retained = state.pendingCheckpoint ?? state.pendingRetirement;
        if (
          retained &&
          (!state.scheduling || state.scheduling.status === "in_flight")
        ) {
          // Old state or an expired in-flight watchdog cannot prove non-execution.
          const reason = state.scheduling
            ? "response_unknown"
            : "legacy_pending_unknown";
          state.scheduling = {
            intentId: retained.intentId,
            attempts: state.scheduling?.attempts ?? 0,
            failures: state.scheduling?.failures ?? 0,
            ...state.scheduling,
            status: "blocked",
            reason,
            nextAction: "inspect_exact_intent",
          };
          await tx.put(STATE_KEY, state);
          await tx.deleteAlarm();
          return {
            kind: "blocked" as const,
            intentId: retained.intentId,
            reason,
          };
        }
        if (
          !state.pendingCheckpoint &&
          (state.pendingRetirement || state.firstUncheckpointedAt === null)
        ) {
          state.pendingRetirement ??= {
            intentId: newUuidV7(),
            targetEpoch: state.activityEpoch,
            retryAt: now,
          };
          state.pendingRetirement.retryAt =
            now +
            policy.coordinator.admissionWaitMs +
            policy.operations.defaultOperationTimeoutMs +
            policy.maintenance.alarmRetryDelayMs;
          state.scheduling = this.admit(
            state.scheduling,
            state.pendingRetirement.intentId,
          );
          await tx.put(STATE_KEY, state);
          await tx.setAlarm(state.pendingRetirement.retryAt);
          return {
            kind: "retire" as const,
            intentId: state.pendingRetirement.intentId,
          };
        }
        state.pendingCheckpoint ??= {
          intentId: newUuidV7(),
          targetEpoch: state.activityEpoch,
          reason: "retirement",
          retryAt: now,
          newerActivityAt: null,
          retire: true,
        };
        // A crash/lost RPC leaves in-flight admission. The watchdog blocks for
        // inspection instead of authorizing another checkpoint mutation.
        state.pendingCheckpoint.deferred = false;
        state.pendingCheckpoint.retryAt =
          now +
          policy.coordinator.admissionWaitMs +
          policy.operations.checkpointTimeoutMs +
          policy.maintenance.alarmRetryDelayMs;
        state.scheduling = this.admit(
          state.scheduling,
          state.pendingCheckpoint.intentId,
        );
        await tx.put(STATE_KEY, state);
        await tx.setAlarm(state.pendingCheckpoint.retryAt);
        return { kind: "checkpoint" as const, ...state.pendingCheckpoint };
      });
      return { projectId, policy, pending };
    };
    const initialized = await initialize().catch((cause: unknown) => {
      try {
        const telemetry = requestTelemetry(
          this.env,
          undefined,
          undefined,
          undefined,
          this.ctx,
        );
        let projectId: string | undefined;
        try {
          projectId = formatProjectId(this.projectId());
        } catch {
          /* Invalid identity is the primary initialization failure. */
        }
        telemetry
          .child(projectId ? { project_id: projectId } : {})
          .capture(enrichError(cause, { phase: "maintenance.initialize" }));
      } catch {
        // Last-resort pre-context evidence must never replace the primary.
        try {
          console.error(projectPrivateError(cause).evidence);
        } catch {
          /* Original is rethrown below. */
        }
      }
      throw cause;
    });
    const { projectId, policy, pending } = initialized;
    if (!pending) return;
    const telemetry = requestTelemetry(
      this.env,
      undefined,
      pending.intentId,
      undefined,
      this.ctx,
    ).child({ project_id: formatProjectId(projectId) });
    let stage = `maintenance.${pending.kind}`;
    let retryable = false;
    try {
      if (pending.kind === "blocked")
        throw new VibeEasyError("workspace.outcome_unknown", {
          cause: new Error(pending.reason),
        });
      if (pending.kind === "retire") {
        const outcome = await this.env.WORKSPACE_MAINTENANCE.retire(
          projectId,
          pending.intentId,
        );
        if (outcome === "unknown")
          throw new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("idle_retirement_unknown"),
          });
        stage = "maintenance.retirement_persist";
        await this.ctx.storage.transaction(async (tx) => {
          const state = await tx.get<MaintenanceState>(STATE_KEY);
          if (!state || state.pendingRetirement?.intentId !== pending.intentId)
            return;
          state.lastRetirement = outcome;
          state.pendingRetirement = undefined;
          state.scheduling = undefined;
          state.retirementRetryAt =
            Date.now() + policy.maintenance.alarmRetryDelayMs;
          await tx.put(STATE_KEY, state);
          if (
            (outcome === "retired" || outcome === "cold") &&
            state.firstUncheckpointedAt === null
          )
            await tx.deleteAlarm();
          else
            await tx.setAlarm(
              Date.now() + policy.maintenance.alarmRetryDelayMs,
            );
        });
        return;
      }
      const result = await this.env.WORKSPACE_MAINTENANCE.checkpoint(
        projectId,
        pending.intentId,
        pending.retire ?? false,
      );
      if (result.outcome === "retryable") {
        retryable = true;
        stage = "maintenance.checkpoint_pre_effect";
        throw result.failure;
      }
      stage = "maintenance.checkpoint_persist";
      await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<MaintenanceState>(STATE_KEY);
        if (!state || state.pendingCheckpoint?.intentId !== pending.intentId)
          return;
        if (result.outcome === "deferred") {
          // This delivery settled without checkpointing. Retain exact intent
          // and coverage; only this proven no-effect outcome may defer quietly.
          if (state.scheduling) state.scheduling.status = "waiting";
          state.pendingCheckpoint.deferred = true;
          state.pendingCheckpoint.retryAt =
            Date.now() + policy.maintenance.alarmRetryDelayMs;
          await tx.put(STATE_KEY, state);
          await tx.setAlarm(
            Math.max(
              Date.now() + policy.maintenance.alarmRetryDelayMs,
              this.due(state) ?? 0,
            ),
          );
          return;
        }
        state.checkpointedEpoch = Math.max(
          state.checkpointedEpoch,
          pending.targetEpoch,
        );
        state.firstUncheckpointedAt = state.pendingCheckpoint.newerActivityAt;
        state.pendingCheckpoint = null;
        state.pendingRetirement = undefined;
        state.scheduling = undefined;
        if (!result.backgroundActive && state.lastRetirement !== "retired")
          state.lastRetirement = "cold";
        // Resumed writers can mutate after the saved pair. Retain dirty truth
        // for the next retirement attempt; never schedule periodic checkpoints.
        if (result.backgroundActive && state.firstUncheckpointedAt === null) {
          state.firstUncheckpointedAt = Date.now();
        }
        state.retirementRetryAt =
          Date.now() + policy.maintenance.alarmRetryDelayMs;
        await tx.put(STATE_KEY, state);
        const due = this.due(state);
        if (due === null) await tx.deleteAlarm();
        else
          await tx.setAlarm(
            Math.max(Date.now() + policy.maintenance.alarmRetryDelayMs, due),
          );
      });
    } catch (cause) {
      let primary = cause;
      // Recover the existing trusted RPC origin projection before terminal capture.
      try {
        receiveNativeFailure(cause);
      } catch (received) {
        primary = received;
      }
      // A lifecycle denial with retained source intent needs operator attention,
      // unlike a routine public not-found/archived response.
      const report =
        primary instanceof VibeEasyError &&
        (primary.code === "project.archived" ||
          primary.code === "project.not_found")
          ? new VibeEasyError("workspace.outcome_unknown", { cause: primary })
          : primary;
      const errorId = telemetry.capture(enrichError(report, { phase: stage }));
      try {
        await this.ctx.storage.transaction(async (tx) => {
          const state = await tx.get<MaintenanceState>(STATE_KEY);
          if (!state) return;
          const retained = state.pendingCheckpoint ?? state.pendingRetirement;
          if (retained?.intentId !== pending.intentId) return;
          const scheduling =
            state.scheduling ?? this.admit(undefined, pending.intentId);
          scheduling.failures++;
          const reference = {
            at: Date.now(),
            phase: stage,
            ...(errorId ? { errorId } : {}),
          };
          scheduling.firstFailure ??= reference;
          scheduling.lastFailure = reference;
          const canRetry =
            retryable &&
            scheduling.failures < policy.maintenance.transientFailureLimit;
          scheduling.status = canRetry ? "backoff" : "blocked";
          // Only canonical owned codes are retained, never provider prose.
          scheduling.reason = retryable
            ? canRetry
              ? "pre_effect_failure"
              : "transient_budget_exhausted"
            : primary instanceof VibeEasyError
              ? primary.code
              : "unclassified_outcome";
          if (pending.kind === "blocked") scheduling.reason = pending.reason;
          scheduling.nextAction = canRetry
            ? "retry_pre_effect"
            : "inspect_exact_intent";
          state.scheduling = scheduling;
          if (canRetry)
            retained.retryAt =
              Date.now() +
              Math.min(
                policy.maintenance.failureBackoffMaxMs,
                policy.maintenance.alarmRetryDelayMs *
                  2 ** (scheduling.failures - 1),
              );
          await tx.put(STATE_KEY, state);
          if (canRetry) await tx.setAlarm(retained.retryAt);
          else await tx.deleteAlarm();
        });
      } catch (reschedule) {
        telemetry.capture(
          enrichError(reschedule, { phase: "maintenance.reschedule" }),
        );
        throw new AggregateError(
          [primary, reschedule],
          "maintenance_reschedule_failed",
          { cause: primary },
        );
      }
    }
  }
}

export async function markProjectMutableActivity(
  env: Env,
  projectId: string,
): Promise<void> {
  assertInternalProjectId(projectId);
  await env.PROJECT_MAINTENANCE.getByName(projectId).markMutableActivity();
}
