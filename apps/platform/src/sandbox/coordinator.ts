import { DurableObject } from "cloudflare:workers";
import type { BrowserSessionRecord } from "../browser/coordinator-client.js";
import {
  BrowserObserver,
  BrowserObserverAttachError,
} from "../browser/observer.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import type { ProjectEffectKind } from "../ide/project-operation.js";
import {
  type AcquireResult,
  acquireLease,
  cancelLeaseWaiter,
  emptyState,
  heartbeatLease,
  type LeaseState,
  releaseLease,
} from "./coordinator-lease.js";

const STATE_KEY = "lease-queue";
const BROWSER_KEY = "browser-session";
const SOURCE_GENERATION_KEY = "source-generation";
const EFFECTS_KEY = "admitted-effects";
const RECYCLE_KEY = "recycle-identity";
const QUEUE_EPOCH_KEY = "queue-epoch";
const RECOVERY_KEY = "source-recovery";
export type SourceRecovery = {
  id: string;
  owner: LeaseState["recoveryOwner"];
  sourceGeneration: number;
  status: "pending" | "blocked" | "preserved" | "cold";
  reason:
    | "settlement_required"
    | "native_barrier_required"
    | "physical_state_unknown"
    | "bookkeeping_only";
  runtimeGeneration?: string;
  /** Sticky across later recoveries; only verified continuity may resolve it. */
  continuityRisk: boolean;
};
type AdmittedEffect = {
  token: string;
  kind: ProjectEffectKind;
  receiverSettled?: boolean;
};
type AdmittedEffects = Record<string, AdmittedEffect>;

/** One instance per internal project UUID. Call only after project authorization. */
export class ProjectCoordinator extends DurableObject<Env> {
  private browserObserver?: BrowserObserver;
  private recycling?: Promise<boolean>;

  /** Private, non-waking evidence for operator inspection and checkpoint continuity. */
  async inspectSourceRecovery(): Promise<SourceRecovery | null> {
    return (await this.ctx.storage.get<SourceRecovery>(RECOVERY_KEY)) ?? null;
  }

  async queueEpoch(): Promise<{ epoch: number; now: number }> {
    const epoch = (await this.ctx.storage.get<number>(QUEUE_EPOCH_KEY)) ?? 0;
    // Admission deadlines and their validation use this owning clock, not a
    // timestamp from a different Worker isolate.
    return { epoch, now: Date.now() };
  }

  /** Older physical-reset receivers must fail closed during a rolling upgrade. */
  async admitRecycle(_id: string): Promise<boolean> {
    return false;
  }

  async completeRecycle(
    _id: string,
    _runtimeGeneration?: string | null,
  ): Promise<boolean> {
    return false;
  }

  async admitSourceRecovery(id: string): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      const identity = await tx.get<string>(RECYCLE_KEY);
      const recovery = await tx.get<SourceRecovery>(RECOVERY_KEY);
      const effects = (await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
      if (
        !state?.needsRecycle ||
        state.active ||
        identity !== id ||
        recovery?.id !== id ||
        recovery.status !== "pending" ||
        recovery.owner?.nativeEffects !== false ||
        recovery.owner.epoch !== state.currentEpoch ||
        Object.keys(effects).length
      )
        return false;
      effects[id] = { token: id, kind: "compute" };
      await tx.put(EFFECTS_KEY, effects);
      return true;
    });
  }

  async completeSourceRecovery(
    id: string,
    runtimeGeneration: string | null,
  ): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      const effects = (await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
      const recovery = await tx.get<SourceRecovery>(RECOVERY_KEY);
      if (
        !state?.needsRecycle ||
        state.active ||
        (await tx.get<string>(RECYCLE_KEY)) !== id ||
        effects[id]?.token !== id ||
        recovery?.id !== id ||
        recovery.status !== "pending" ||
        recovery.owner?.epoch !== state.currentEpoch
      )
        return false;
      delete effects[id];
      if (Object.keys(effects).length)
        throw new Error("work_admitted_during_recycle");
      await tx.delete(EFFECTS_KEY);
      await tx.put(RECOVERY_KEY, {
        ...recovery,
        status: runtimeGeneration ? "preserved" : "cold",
        reason: "bookkeeping_only",
        continuityRisk: recovery.continuityRisk || runtimeGeneration === null,
        ...(runtimeGeneration ? { runtimeGeneration } : {}),
      } satisfies SourceRecovery);
      state.needsRecycle = false;
      delete state.recoveryOwner;
      await tx.put(STATE_KEY, state);
      await tx.delete(RECYCLE_KEY);
      return true;
    });
  }

  /** Admission and revocation linearize in the same durable ownership store. */
  async admitEffect(
    token: string,
    id: string,
    kind: ProjectEffectKind,
    native?: boolean,
  ): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/.test(id) || !["compute", "durable"].includes(kind))
      throw new TypeError("Invalid Project effect");
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      if (
        state?.active?.token !== token ||
        state.active.expiresAt <= Date.now()
      )
        return false;
      const effects = (await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
      // No effect replay, even under the same lease.
      if (effects[id]) return false;
      effects[id] = { token, kind };
      // Older receivers omit this field. Only the current trusted application
      // callback owner can explicitly declare a non-native effect.
      if (native !== false) {
        state.active.nativeEffects = true;
        await tx.put(STATE_KEY, state);
      }
      await tx.put(EFFECTS_KEY, effects);
      return true;
    });
  }

  async durableReceiverSettled(
    token: string,
    id: string,
    recycle: boolean,
  ): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const effects = (await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
      if (effects[id]?.token !== token || effects[id].kind !== "durable")
        return false;
      effects[id].receiverSettled = true;
      await tx.put(EFFECTS_KEY, effects);
      if (recycle) {
        const state = await tx.get<LeaseState>(STATE_KEY);
        if (state) {
          state.needsRecycle = true;
          await tx.put(STATE_KEY, state);
        }
      }
      return true;
    });
  }

  /** Only the admitted execution owner reports settlement; expiry never does. */
  async settleEffect(
    token: string,
    id: string,
    recycle: boolean,
  ): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const effects = (await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
      if (effects[id]?.token !== token) return false;
      delete effects[id];
      if (Object.keys(effects).length) await tx.put(EFFECTS_KEY, effects);
      else await tx.delete(EFFECTS_KEY);
      if (recycle) {
        const state = await tx.get<LeaseState>(STATE_KEY);
        if (state) {
          state.needsRecycle = true;
          await tx.put(STATE_KEY, state);
        }
      }
      return true;
    });
  }

  async revoke(token: string): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      if (state?.active?.token !== token) return false;
      state.active.expiresAt = 0;
      state.needsRecycle = true;
      state.recoveryOwner ??= { ...state.active };
      await tx.put(STATE_KEY, state);
      return true;
    });
  }

  async sourceGeneration(token: string): Promise<number | null> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      if (
        state?.active?.token !== token ||
        state.active.expiresAt <= Date.now() ||
        state.needsRecycle
      )
        return null;
      if (
        Object.keys((await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {}).length
      )
        return null;
      return (await tx.get<number>(SOURCE_GENERATION_KEY)) ?? 0;
    });
  }

  async advanceSourceGeneration(token: string): Promise<number | null> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      if (
        state?.active?.token !== token ||
        state.active.expiresAt <= Date.now() ||
        state.needsRecycle
      )
        return null;
      if (
        Object.keys((await tx.get<AdmittedEffects>(EFFECTS_KEY)) ?? {}).length
      )
        return null;
      const next = ((await tx.get<number>(SOURCE_GENERATION_KEY)) ?? 0) + 1;
      if (!Number.isSafeInteger(next))
        throw new Error("source_generation_exhausted");
      await tx.put(SOURCE_GENERATION_KEY, next);
      return next;
    });
  }

  async startBrowserObserver(
    token: string,
    generation: string,
    initialNavigation = false,
  ): Promise<boolean> {
    const record = await this.getBrowserSession(token);
    if (!record || record.generation !== generation) return false;
    if (
      this.browserObserver?.generation === generation &&
      this.browserObserver.active
    )
      return true;
    const previous = this.browserObserver;
    const observer = new BrowserObserver(
      generation,
      getQuotaPolicy(this.env).observation,
      getRuntimeConfig(this.env).browser,
    );
    this.browserObserver = observer;
    try {
      await previous?.close();
      if (
        this.browserObserver !== observer ||
        (await this.getBrowserSession(token))?.generation !== generation
      )
        return false;
      await observer.attach(this.env.BROWSER, record, initialNavigation);
      const current = await this.getBrowserSession(token);
      if (
        current?.generation !== generation ||
        this.browserObserver !== observer
      ) {
        await observer.close();
        if (this.browserObserver === observer) this.browserObserver = undefined;
        return false;
      }
      return true;
    } catch (error) {
      // Only the fixed attachment phase is diagnostic; provider/page errors may
      // contain URLs or application data and must not reach Worker logs.
      console.warn({
        event: "browser.observer_attach_failed",
        phase:
          error instanceof BrowserObserverAttachError ? error.phase : "unknown",
      });
      await observer.close();
      if (this.browserObserver === observer) this.browserObserver = undefined;
      return false;
    }
  }

  async stopBrowserObserver(
    token: string,
    generation: string,
  ): Promise<boolean> {
    const record = await this.getBrowserSession(token);
    if (!record || record.generation !== generation) return false;
    const observer = this.browserObserver;
    if (observer?.generation === generation) {
      this.browserObserver = undefined;
      await observer.close();
    }
    return true;
  }

  async inspectBrowser(
    token: string,
    generation: string,
    cursor: string | undefined,
    maxEvents: number,
  ) {
    const record = await this.getBrowserSession(token);
    if (
      !record ||
      record.generation !== generation ||
      record.readiness === "opening"
    )
      return null;
    if (
      !this.browserObserver?.active ||
      this.browserObserver.generation !== generation
    ) {
      if (!(await this.startBrowserObserver(token, generation))) return null;
    }
    const observer = this.browserObserver;
    try {
      return (await observer?.inspect(cursor, maxEvents)) ?? null;
    } catch {
      await observer?.close();
      if (this.browserObserver === observer) this.browserObserver = undefined;
      return null;
    }
  }

  async getBrowserSession(token: string): Promise<BrowserSessionRecord | null> {
    return this.ctx.storage.transaction(async (tx) => {
      const current = await tx.get<LeaseState>(STATE_KEY);
      if (
        !current?.active ||
        current.active.token !== token ||
        current.active.expiresAt <= Date.now()
      ) {
        return null;
      }
      return (await tx.get<BrowserSessionRecord>(BROWSER_KEY)) ?? null;
    });
  }

  async putBrowserSession(
    token: string,
    record: BrowserSessionRecord,
  ): Promise<boolean> {
    return this.ctx.storage.transaction(async (tx) => {
      const current = await tx.get<LeaseState>(STATE_KEY);
      if (
        !current?.active ||
        current.active.token !== token ||
        current.active.expiresAt <= Date.now()
      ) {
        return false;
      }
      await tx.put(BROWSER_KEY, record);
      return true;
    });
  }

  async clearBrowserSession(
    token: string,
    generation: string,
  ): Promise<boolean> {
    const result = await this.ctx.storage.transaction(async (tx) => {
      const current = await tx.get<LeaseState>(STATE_KEY);
      if (
        !current?.active ||
        current.active.token !== token ||
        current.active.expiresAt <= Date.now()
      ) {
        return false;
      }
      const record = await tx.get<BrowserSessionRecord>(BROWSER_KEY);
      if (record?.generation === generation) {
        await tx.delete(BROWSER_KEY);
      }
      return { authorized: true, cleared: record?.generation === generation };
    });
    if (result && typeof result === "object") {
      if (result.cleared && this.browserObserver?.generation === generation) {
        const observer = this.browserObserver;
        this.browserObserver = undefined;
        await observer.close();
      }
      return result.authorized;
    }
    return false;
  }
  private getProjectId(): string {
    return this.ctx.id.name ?? this.ctx.id.toString();
  }

  private async recycleSandboxIfPending(): Promise<boolean> {
    let identity: string | undefined;
    const block = async () =>
      this.ctx.storage.transaction(async (tx) => {
        const recovery = await tx.get<SourceRecovery>(RECOVERY_KEY);
        if (
          recovery &&
          recovery.id === identity &&
          recovery.status === "pending"
        )
          await tx.put(RECOVERY_KEY, {
            ...recovery,
            status: "blocked",
            reason: "physical_state_unknown",
            continuityRisk: true,
          });
      });
    try {
      // A pending reply may have been produced before another caller finished
      // recycling. Recheck durable truth before a new physical side effect.
      const state = await this.ctx.storage.get<LeaseState>(STATE_KEY);
      if (!state?.needsRecycle) return true;
      if (state.active) return false;
      if (
        Object.keys(
          (await this.ctx.storage.get<AdmittedEffects>(EFFECTS_KEY)) ?? {},
        ).length
      )
        return false;
      const projectId = this.getProjectId();
      const sandbox = this.env.PROJECT_SANDBOX.getByName(projectId);
      identity = await this.ctx.storage.get<string>(RECYCLE_KEY);
      if (!identity) return false;
      const recovered = await sandbox.recycleCompute(identity);
      if (!recovered) await block();
      return recovered;
    } catch {
      if (identity) await block().catch(() => {});
      return false;
    }
  }

  async acquire(
    ticket: string,
    queueEpoch: number,
    admissionDeadline: number,
  ): Promise<AcquireResult> {
    this.validateTicket(ticket);
    this.validateAdmissionDeadline(admissionDeadline);

    const result = await this.ctx.storage.transaction(async (transaction) => {
      if (
        queueEpoch !== ((await transaction.get<number>(QUEUE_EPOCH_KEY)) ?? 0)
      ) {
        return { status: "cancelled" } as const;
      }
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const next = acquireLease(
        current,
        ticket,
        Date.now(),
        () => crypto.randomUUID(),
        getRuntimeConfig(this.env).coordinator,
        admissionDeadline,
      );
      if (next.result.status === "recycle_pending" && !next.state.active) {
        const id =
          (await transaction.get<string>(RECYCLE_KEY)) ?? crypto.randomUUID();
        await transaction.put(RECYCLE_KEY, id);
        const effects =
          (await transaction.get<AdmittedEffects>(EFFECTS_KEY)) ?? {};
        const previous = await transaction.get<SourceRecovery>(RECOVERY_KEY);
        const recovery: SourceRecovery =
          previous?.id === id
            ? previous
            : {
                id,
                owner: next.state.recoveryOwner,
                sourceGeneration:
                  (await transaction.get<number>(SOURCE_GENERATION_KEY)) ?? 0,
                status: "pending",
                reason: "bookkeeping_only",
                continuityRisk: previous?.continuityRisk ?? false,
              };
        if (
          Object.keys(effects).length &&
          recovery.reason !== "physical_state_unknown"
        ) {
          recovery.status = "blocked";
          recovery.reason = "settlement_required";
        } else if (next.state.recoveryOwner?.nativeEffects !== false) {
          recovery.status = "blocked";
          recovery.reason = "native_barrier_required";
        } else if (recovery.reason === "settlement_required") {
          recovery.status = "pending";
          recovery.reason = "bookkeeping_only";
        }
        await transaction.put(RECOVERY_KEY, recovery);
        if (
          recovery.status === "blocked" &&
          (!Object.keys(effects).length ||
            recovery.reason === "physical_state_unknown")
        ) {
          next.state.waiters = next.state.waiters.filter(
            (waiter) => waiter.ticket !== ticket,
          );
          await transaction.put(STATE_KEY, next.state);
          return { status: "recovery_required" } as const;
        }
      }
      if (
        next.result.status === "recycle_pending" &&
        Object.keys((await transaction.get<AdmittedEffects>(EFFECTS_KEY)) ?? {})
          .length
      ) {
        // Refused requests have no live polling caller to retain FIFO position.
        next.state.waiters = next.state.waiters.filter(
          (waiter) => waiter.ticket !== ticket,
        );
        await transaction.put(STATE_KEY, next.state);
        return { status: "effects_pending" } as const;
      }
      await transaction.put(STATE_KEY, next.state);
      return next.result;
    });
    if (result.status !== "recycle_pending") return result;
    if ((await this.ctx.storage.get<LeaseState>(STATE_KEY))?.active)
      return result;
    // The exact non-destructive native barrier runs outside the transaction.
    // Only completeSourceRecovery(identity) clears the durable recovery fence. A late
    // caller continuation must never clear a newer recovery's state.
    this.recycling ??= this.recycleSandboxIfPending().finally(() => {
      this.recycling = undefined;
    });
    if (!(await this.recycling)) {
      await this.ctx.storage.transaction(async (tx) => {
        const state = await tx.get<LeaseState>(STATE_KEY);
        if (state) {
          state.waiters = state.waiters.filter(
            (waiter) => waiter.ticket !== ticket,
          );
          await tx.put(STATE_KEY, state);
        }
      });
      return { status: "recovery_required" };
    }
    return this.ctx.storage.transaction(async (transaction) => {
      if (
        queueEpoch !== ((await transaction.get<number>(QUEUE_EPOCH_KEY)) ?? 0)
      ) {
        return { status: "cancelled" } as const;
      }
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const next = acquireLease(
        current,
        ticket,
        Date.now(),
        () => crypto.randomUUID(),
        getRuntimeConfig(this.env).coordinator,
        admissionDeadline,
      );
      await transaction.put(STATE_KEY, next.state);
      return next.result;
    });
  }

  private validateTicket(ticket: string): void {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        ticket,
      )
    )
      throw new Error("Invalid lease ticket");
  }

  private validateAdmissionDeadline(deadline: number): void {
    if (
      !Number.isSafeInteger(deadline) ||
      deadline >
        Date.now() + getRuntimeConfig(this.env).coordinator.admissionWaitMs
    )
      throw new TypeError("Invalid admission deadline");
  }

  async cancelWaiter(
    ticket: string,
    queueEpoch: number,
    admissionDeadline: number,
  ): Promise<AcquireResult> {
    this.validateTicket(ticket);
    this.validateAdmissionDeadline(admissionDeadline);
    return this.ctx.storage.transaction(async (tx) => {
      if (queueEpoch !== ((await tx.get<number>(QUEUE_EPOCH_KEY)) ?? 0))
        return { status: "cancelled" } as const;
      const current = (await tx.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const next = cancelLeaseWaiter(
        current,
        ticket,
        Date.now(),
        admissionDeadline,
      );
      await tx.put(STATE_KEY, next.state);
      return next.result;
    });
  }

  async heartbeat(token: string): Promise<boolean> {
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token))
      return false;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const { state, heartbeated } = heartbeatLease(
        current,
        token,
        Date.now(),
        getRuntimeConfig(this.env).coordinator,
      );
      if (heartbeated) {
        await transaction.put(STATE_KEY, state);
      }
      return heartbeated;
    });
  }

  /** Read-only exact completion evidence; absence/legacy/pruned state is unknown. */
  async completion(token: string, epoch: number): Promise<boolean> {
    if (
      typeof token !== "string" ||
      !/^[0-9a-f-]{36}$/.test(token) ||
      !Number.isSafeInteger(epoch) ||
      epoch < 1
    )
      return false;
    const state = await this.ctx.storage.get<LeaseState>(STATE_KEY);
    return (
      state?.completion?.token === token && state.completion.epoch === epoch
    );
  }

  async release(token: string, epoch?: number): Promise<boolean> {
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token))
      return false;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      if (
        Object.keys((await transaction.get<AdmittedEffects>(EFFECTS_KEY)) ?? {})
          .length
      )
        return false;
      if (epoch !== undefined && current.active?.epoch !== epoch) return false;
      const { state, released } = releaseLease(current, token, Date.now());
      // Epochs survive clean release and DO eviction. Tokens are never reused.
      await transaction.put(STATE_KEY, state);
      return released;
    });
  }
}
