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
const leases = new Map<string, { token: string; epoch: number }>();

/** Explicit native fixtures exercise the Sandbox owner's real admission. */
export async function leasedNativeSandbox(
  id: string,
  signal?: AbortSignal,
): Promise<Stub> {
  let freshFixture = false;
  if (!leases.has(id)) {
    freshFixture = true;
    const admission =
      await env.PROJECT_SANDBOX.getByName(id).claimWorkspaceMutation();
    if (admission.status !== "admitted")
      throw new Error("Native fixture admission unavailable");
    leases.set(id, {
      token: admission.owner.token,
      epoch: admission.owner.epoch,
    });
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
/** Model a new submission after this fixture has proved its old compute gone. */
export async function renewNativeFixtureAdmission(id: string): Promise<void> {
  const previous = leases.get(id);
  if (!previous) throw new Error("Native fixture admission missing");
  const sandbox = env.PROJECT_SANDBOX.getByName(id);
  if (!(await sandbox.releaseWorkspaceMutation(previous.token, previous.epoch)))
    throw new Error("Native fixture writer has not settled");
  const next = await sandbox.claimWorkspaceMutation();
  if (next.status !== "admitted")
    throw new Error("Native fixture successor admission unavailable");
  leases.set(id, { token: next.owner.token, epoch: next.owner.epoch });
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
    await env.PROJECT_SANDBOX.getByName(id).releaseWorkspaceMutation(
      lease.token,
      lease.epoch,
    );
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
