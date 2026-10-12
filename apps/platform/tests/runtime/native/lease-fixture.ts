import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { afterEach } from "vitest";
import {
  NATIVE_OPERATIONS,
  type NativeOperation,
} from "../../../src/sandbox/native-io.js";

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
const originals = new WeakMap<Stub, Stub>();
export function rawNativeSandbox(stub: Stub): Stub {
  return originals.get(stub) ?? stub;
}
const leases = new Map<
  string,
  { token: string; heartbeat: ReturnType<typeof setInterval> }
>();

/** Explicit native fixtures exercise receiver admission with real coordinator tokens. */
export async function leasedNativeSandbox(
  id: string,
  signal?: AbortSignal,
): Promise<Stub> {
  let freshFixture = false;
  if (!leases.has(id)) {
    freshFixture = true;
    const authority = env.PROJECT_COORDINATOR.getByName(id);
    const lease = await authority.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + DEFAULT_RUNTIME_CONFIG.coordinator.admissionWaitMs,
    );
    if (lease.status !== "acquired")
      throw new Error("Native fixture lease unavailable");
    const heartbeat = setInterval(() => {
      void env.PROJECT_COORDINATOR.getByName(id)
        .heartbeat(lease.token)
        .catch(() => {});
    }, DEFAULT_RUNTIME_CONFIG.coordinator.clientHeartbeatIntervalMs);
    leases.set(id, { token: lease.token, heartbeat });
  }
  const sandbox = currentNativeSandbox(id, signal);
  if (freshFixture) {
    // IDs are newly owned synthetic Projects. Initialize through the admitted
    // receiver before source/commands, as new durable Project admission permits.
    await sandbox.admitSourceContinuity(
      true,
      null,
      Date.now() + DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
    );
  }
  return sandbox;
}
export function nativeLeaseToken(id: string): string {
  const lease = leases.get(id);
  if (!lease) throw new Error("Native fixture lease missing");
  return lease.token;
}
export function currentNativeSandbox(id: string, signal?: AbortSignal): Stub {
  const token = nativeLeaseToken(id);
  const stub = env.PROJECT_SANDBOX.getByName(id);
  const facade = new Proxy(stub, {
    get(target, property) {
      if (NATIVE_OPERATIONS.includes(property as NativeOperation))
        return async (...args: unknown[]) => {
          signal?.throwIfAborted();
          const result = await target.perform(
            token,
            property as NativeOperation,
            args,
          );
          if (
            result &&
            typeof result === "object" &&
            "kind" in result &&
            result.kind === "ownership_revoked"
          )
            throw new Error("Native fixture ownership revoked");
          return result;
        };
      const value = Reflect.get(target, property);
      return typeof value === "function"
        ? (...args: unknown[]) => Reflect.apply(value, target, args)
        : value;
    },
  });
  originals.set(facade, stub);
  return facade;
}
afterEach(async () => {
  for (const [id, lease] of leases) {
    clearInterval(lease.heartbeat);
    await env.PROJECT_COORDINATOR.getByName(id).release(lease.token);
    await runInDurableObject(
      env.PROJECT_MAINTENANCE.getByName(id),
      async (_instance, state) => {
        await state.storage.deleteAll();
        await state.storage.deleteAlarm();
      },
    );
  }
  leases.clear();
});
