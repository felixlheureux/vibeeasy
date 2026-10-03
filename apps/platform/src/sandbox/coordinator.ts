import { DurableObject } from "cloudflare:workers";
import type { BrowserSessionRecord } from "../browser/coordinator-client.js";
import {
  BrowserObserver,
  BrowserObserverAttachError,
} from "../browser/observer.js";
import { type Env, getQuotaPolicy, getRuntimeConfig } from "../env.js";
import {
  type AcquireResult,
  acquireLease,
  emptyState,
  heartbeatLease,
  type LeaseState,
  releaseLease,
} from "./coordinator-lease.js";
import { getProjectSandbox } from "./runtime.js";

const STATE_KEY = "lease-queue";
const BROWSER_KEY = "browser-session";
const SOURCE_GENERATION_KEY = "source-generation";

/** One instance per internal project UUID. Call only after project authorization. */
export class ProjectCoordinator extends DurableObject<Env> {
  private browserObserver?: BrowserObserver;
  private recycling?: Promise<boolean>;

  async sourceGeneration(token: string): Promise<number | null> {
    return this.ctx.storage.transaction(async (tx) => {
      const state = await tx.get<LeaseState>(STATE_KEY);
      if (
        state?.active?.token !== token ||
        state.active.expiresAt <= Date.now()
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
        state.active.expiresAt <= Date.now()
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
  ): Promise<boolean> {
    const record = await this.getBrowserSession(token);
    if (!record || record.generation !== generation) return false;
    if (
      this.browserObserver?.generation === generation &&
      this.browserObserver.active
    )
      return true;
    await this.browserObserver?.close();
    const observer = new BrowserObserver(
      generation,
      getQuotaPolicy(this.env).observation,
      getRuntimeConfig(this.env).browser,
    );
    this.browserObserver = observer;
    try {
      await observer.attach(this.env.BROWSER, record);
      const current = await this.getBrowserSession(token);
      if (current?.generation !== generation) {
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
      this.browserObserver = undefined;
      return false;
    }
  }

  async inspectBrowser(
    token: string,
    generation: string,
    cursor: string | undefined,
    maxEvents: number,
  ) {
    const record = await this.getBrowserSession(token);
    if (!record || record.generation !== generation) return null;
    if (
      !this.browserObserver?.active ||
      this.browserObserver.generation !== generation
    ) {
      if (!(await this.startBrowserObserver(token, generation))) return null;
    }
    try {
      return (await this.browserObserver?.inspect(cursor, maxEvents)) ?? null;
    } catch {
      await this.browserObserver?.close();
      this.browserObserver = undefined;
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
    try {
      // A pending reply may have been produced before another caller finished
      // recycling. Recheck durable truth before a new physical side effect.
      const state = await this.ctx.storage.get<LeaseState>(STATE_KEY);
      if (!state?.needsRecycle) return true;
      const projectId = this.getProjectId();
      const sandbox = getProjectSandbox(this.env, projectId);
      await sandbox.destroyCompute({
        purpose: "lease_recovery",
        correlationId: crypto.randomUUID(),
      });
      return true;
    } catch {
      return false;
    }
  }

  async acquire(ticket: string): Promise<AcquireResult> {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
        ticket,
      )
    )
      throw new Error("Invalid lease ticket");

    const result = await this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const next = acquireLease(
        current,
        ticket,
        Date.now(),
        () => crypto.randomUUID(),
        getRuntimeConfig(this.env).coordinator,
      );
      await transaction.put(STATE_KEY, next.state);
      return next.result;
    });
    if (result.status !== "recycle_pending") return result;
    // Provider mutation stays outside the durable transaction. Pending state
    // blocks every arrival until physical shutdown is confirmed.
    this.recycling ??= (async () => {
      if (!(await this.recycleSandboxIfPending())) return false;
      await this.ctx.storage.transaction(async (transaction) => {
        const current =
          (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
        if (!current.needsRecycle) return;
        if (current.active) throw new Error("lease_granted_before_recycle");
        current.needsRecycle = false;
        await transaction.put(STATE_KEY, current);
      });
      return true;
    })().finally(() => {
      this.recycling = undefined;
    });
    if (!(await this.recycling)) return result;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const next = acquireLease(
        current,
        ticket,
        Date.now(),
        () => crypto.randomUUID(),
        getRuntimeConfig(this.env).coordinator,
      );
      await transaction.put(STATE_KEY, next.state);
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

  async release(token: string): Promise<boolean> {
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token))
      return false;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const { state, released } = releaseLease(current, token, Date.now());
      if (!state.active && state.waiters.length === 0 && !state.needsRecycle) {
        await transaction.delete(STATE_KEY);
      } else {
        await transaction.put(STATE_KEY, state);
      }
      return released;
    });
  }
}
