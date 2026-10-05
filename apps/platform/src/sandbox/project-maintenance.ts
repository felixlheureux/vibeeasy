import { DurableObject } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { type Env, getRuntimeConfig } from "../env.js";
import { requestTelemetry } from "../observability.js";
import { assertInternalProjectId } from "./runtime.js";

type PendingCheckpoint = {
  intentId: string;
  targetEpoch: number;
  reason: "idle" | "max_age";
  retryAt: number;
  newerActivityAt: number | null;
};
export type MaintenanceState = {
  activityEpoch: number;
  checkpointedEpoch: number;
  firstUncheckpointedAt: number | null;
  lastMutableActivityAt: number;
  pendingCheckpoint: PendingCheckpoint | null;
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
    if (state.pendingCheckpoint) return state.pendingCheckpoint.retryAt;
    if (state.firstUncheckpointedAt === null) return null;
    const policy = getRuntimeConfig(this.env).maintenance;
    return Math.min(
      state.lastMutableActivityAt + policy.idleCheckpointDelayMs,
      state.firstUncheckpointedAt + policy.maxUncheckpointedAgeMs,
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
      if (state.pendingCheckpoint)
        state.pendingCheckpoint.newerActivityAt ??= now;
      await tx.put(STATE_KEY, state);
      const due = this.due(state);
      if (due !== null) await tx.setAlarm(due);
    });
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
      state.pendingCheckpoint ??= {
        intentId: newUuidV7(),
        targetEpoch: state.activityEpoch,
        reason:
          state.firstUncheckpointedAt !== null &&
          state.firstUncheckpointedAt +
            policy.maintenance.maxUncheckpointedAgeMs <=
            now
            ? "max_age"
            : "idle",
        retryAt: now,
        newerActivityAt: null,
      };
      // A crash/lost RPC cannot consume the last scheduled retry. Admission and
      // checkpoint clocks remain bounded independently of the alarm schedule.
      state.pendingCheckpoint.retryAt =
        now +
        policy.coordinator.admissionWaitMs +
        policy.operations.checkpointTimeoutMs +
        policy.maintenance.alarmRetryDelayMs;
      await tx.put(STATE_KEY, state);
      await tx.setAlarm(state.pendingCheckpoint.retryAt);
      return state.pendingCheckpoint;
    });
    if (!pending) return;
    try {
      const result = await this.env.WORKSPACE_MAINTENANCE.checkpoint(
        projectId,
        pending.intentId,
      );
      await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<MaintenanceState>(STATE_KEY);
        if (!state || state.pendingCheckpoint?.intentId !== pending.intentId)
          return;
        state.checkpointedEpoch = Math.max(
          state.checkpointedEpoch,
          pending.targetEpoch,
        );
        state.firstUncheckpointedAt = state.pendingCheckpoint.newerActivityAt;
        state.pendingCheckpoint = null;
        // Running customer processes and sockets can change D1/source without
        // another HTTP request. Conservatively begin a fresh dirty interval.
        if (result.backgroundActive) {
          state.activityEpoch++;
          state.firstUncheckpointedAt ??= Date.now();
          state.lastMutableActivityAt = Date.now();
        }
        await tx.put(STATE_KEY, state);
        const due = this.due(state);
        if (due === null) await tx.deleteAlarm();
        else await tx.setAlarm(Math.max(Date.now(), due));
      });
    } catch (cause) {
      requestTelemetry(this.env).capture(cause);
      // Retain even terminal/unknown intents; only verified completion advances
      // durability. Explicit rescheduling outlives Cloudflare's six retries.
      await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<MaintenanceState>(STATE_KEY);
        if (!state || state.pendingCheckpoint?.intentId !== pending.intentId)
          return;
        state.pendingCheckpoint.retryAt =
          Date.now() + policy.maintenance.alarmRetryDelayMs;
        await tx.put(STATE_KEY, state);
        await tx.setAlarm(state.pendingCheckpoint.retryAt);
      });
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
