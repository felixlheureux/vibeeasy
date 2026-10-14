import { DurableObject } from "cloudflare:workers";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { type Env, getRuntimeConfig } from "../env.js";
import { enrichError } from "../errors.js";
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
export type MaintenanceState = {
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
      !!pending &&
      pending.intentId === intentId &&
      state.activityEpoch === pending.targetEpoch &&
      state.checkpointedEpoch >= pending.targetEpoch &&
      Date.now() >=
        (state.lastActivityAt ?? state.lastMutableActivityAt) +
          getRuntimeConfig(this.env).maintenance.idleRetirementDelayMs
    );
  }

  async alarm(): Promise<void> {
    const projectId = this.projectId();
    const policy = getRuntimeConfig(this.env);
    const now = Date.now();
    const pending = await this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<MaintenanceState>(STATE_KEY);
      if (!state) return null;
      const due = this.due(state);
      if (due === null) return null;
      if (due > now) {
        await tx.setAlarm(due);
        return null;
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
      // A crash/lost RPC cannot consume the last scheduled retry. Admission and
      // checkpoint clocks remain bounded independently of the alarm schedule.
      state.pendingCheckpoint.deferred = false;
      state.pendingCheckpoint.retryAt =
        now +
        policy.coordinator.admissionWaitMs +
        policy.operations.checkpointTimeoutMs +
        policy.maintenance.alarmRetryDelayMs;
      await tx.put(STATE_KEY, state);
      await tx.setAlarm(state.pendingCheckpoint.retryAt);
      return { kind: "checkpoint" as const, ...state.pendingCheckpoint };
    });
    if (!pending) return;
    const telemetry = requestTelemetry(
      this.env,
      undefined,
      pending.intentId,
      undefined,
      this.ctx,
    ).child({ project_id: formatProjectId(projectId) });
    let stage = `maintenance.${pending.kind}`;
    try {
      if (pending.kind === "retire") {
        const outcome = await this.env.WORKSPACE_MAINTENANCE.retire(
          projectId,
          pending.intentId,
        );
        stage = "maintenance.retirement_persist";
        await this.ctx.storage.transaction(async (tx) => {
          const state = await tx.get<MaintenanceState>(STATE_KEY);
          if (!state || state.pendingRetirement?.intentId !== pending.intentId)
            return;
          state.lastRetirement = outcome;
          if (outcome !== "unknown") state.pendingRetirement = undefined;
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
      stage = "maintenance.checkpoint_persist";
      await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<MaintenanceState>(STATE_KEY);
        if (!state || state.pendingCheckpoint?.intentId !== pending.intentId)
          return;
        if (result.outcome === "deferred") {
          // This delivery did not checkpoint. An earlier response may have
          // been lost, so retain its exact intent and coverage for inspection.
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
      telemetry.capture(enrichError(primary, { phase: stage }));
      // Retain even terminal/unknown intents; only verified completion advances
      // durability. Explicit rescheduling outlives Cloudflare's six retries.
      try {
        await this.ctx.storage.transaction(async (tx) => {
          const state = await tx.get<MaintenanceState>(STATE_KEY);
          if (!state) return;
          const retained =
            pending.kind === "checkpoint"
              ? state.pendingCheckpoint
              : state.pendingRetirement;
          if (retained?.intentId !== pending.intentId) return;
          retained.retryAt = Date.now() + policy.maintenance.alarmRetryDelayMs;
          await tx.put(STATE_KEY, state);
          await tx.setAlarm(retained.retryAt);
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
