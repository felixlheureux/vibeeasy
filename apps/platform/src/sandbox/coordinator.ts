import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";
import {
  type AcquireResult,
  acquireLease,
  type LeaseState,
  releaseLease,
} from "./coordinator-lease.js";

const STATE_KEY = "lease-queue";
const emptyState = (): LeaseState => ({ active: null, waiters: [] });

/** One instance per internal app UUID. Call only after app authorization. */
export class AppCoordinator extends DurableObject<Env> {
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
      const { state, result } = acquireLease(current, ticket, Date.now(), () =>
        crypto.randomUUID(),
      );
      await transaction.put(STATE_KEY, state);
      return result;
    });
  }

  async release(token: string): Promise<boolean> {
    if (typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token))
      return false;
    return this.ctx.storage.transaction(async (transaction) => {
      const current =
        (await transaction.get<LeaseState>(STATE_KEY)) ?? emptyState();
      const { state, released } = releaseLease(current, token, Date.now());
      if (released) await transaction.put(STATE_KEY, state);
      return released;
    });
  }
}
