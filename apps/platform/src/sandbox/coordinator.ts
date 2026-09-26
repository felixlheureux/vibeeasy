import { DurableObject } from "cloudflare:workers";
import type { BrowserSessionRecord } from "../browser/coordinator-client.js";
import type { Env } from "../env.js";
import {
  type AcquireResult,
  acquireLease,
  emptyState,
  heartbeatLease,
  type LeaseState,
  releaseLease,
} from "./coordinator-lease.js";
import { getSandboxInstance } from "./runtime.js";

const STATE_KEY = "lease-queue";
const BROWSER_KEY = "browser-session";

/** One instance per internal project UUID. Call only after project authorization. */
export class ProjectCoordinator extends DurableObject<Env> {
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
    return this.ctx.storage.transaction(async (tx) => {
      const current = await tx.get<LeaseState>(STATE_KEY);
      if (
        !current?.active ||
        current.active.token !== token ||
        current.active.expiresAt <= Date.now()
      ) {
        return false;
      }
      const record = await tx.get<BrowserSessionRecord>(BROWSER_KEY);
      if (record?.generation === generation) await tx.delete(BROWSER_KEY);
      return true;
    });
  }
  private getProjectId(): string {
    return this.ctx.id.name ?? this.ctx.id.toString();
  }

  private async recycleSandboxIfPending(): Promise<boolean> {
    try {
      const projectId = this.getProjectId();
      const sandbox = getSandboxInstance(this.env, projectId);
      await sandbox.destroy();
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

    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      let { state, result } = acquireLease(current, ticket, Date.now(), () =>
        crypto.randomUUID(),
      );

      if (result.status === "recycle_pending") {
        const recycled = await this.recycleSandboxIfPending();
        if (recycled) {
          state.needsRecycle = false;
          const retry = acquireLease(state, ticket, Date.now(), () =>
            crypto.randomUUID(),
          );
          state = retry.state;
          result = retry.result;
        }
      }

      if (!state.active && state.waiters.length === 0 && !state.needsRecycle) {
        await transaction.delete(STATE_KEY);
      } else {
        await transaction.put(STATE_KEY, state);
      }
      return result;
    });
  }

  async heartbeat(token: string): Promise<boolean> {
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token))
      return false;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const { state, heartbeated } = heartbeatLease(current, token, Date.now());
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
