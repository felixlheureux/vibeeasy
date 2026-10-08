import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { accountRequest } from "../../src/project-accounts/protocol.js";
import type { MaintenanceState } from "../../src/sandbox/project-maintenance.js";

it("persists Working D1 dirty activity before credential dispatch while passive status leaves maintenance unchanged", async () => {
  const id = newUuidV7();
  const sandbox = env.PROJECT_SANDBOX.getByName(id);
  const coordinator = env.PROJECT_COORDINATOR.getByName(id);
  const maintenance = env.PROJECT_MAINTENANCE.getByName(id);
  const state = () =>
    runInDurableObject(maintenance, async (_instance, ctx) =>
      ctx.storage.get<MaintenanceState>("maintenance"),
    );
  let dispatches = 0;
  await runInDurableObject(sandbox, (instance) => {
    // Only physical transport is substituted; actual native admission, receiver,
    // coordinator and maintenance SQLite own fencing/dirty truth in this proof.
    Reflect.set(instance, "inspectRole", async () => ({
      state: "running",
      id: "role",
      generation: "generation",
    }));
    Reflect.set(instance, "forwardPort", async () => {
      if (++dispatches === 2)
        expect(
          await runInDurableObject(
            env.PROJECT_MAINTENANCE.getByName(id),
            async (_instance, ctx) =>
              ctx.storage.get<MaintenanceState>("maintenance"),
          ),
        ).toMatchObject({
          activityEpoch: 1,
          checkpointedEpoch: 0,
          firstUncheckpointedAt: expect.any(Number),
        });
      return Response.json({ state: "available" });
    });
  });
  const request = (operation: "status" | "create") =>
    accountRequest(
      "0123456789abcdef0123456789abcdef",
      {
        projectId: parseProjectId(formatProjectId(id)),
        target: "working",
        origin: "https://app.test",
      },
      operation,
      operation === "status"
        ? {}
        : {
            email: "first@example.com",
            name: "First",
            password: "browser-password",
          },
    );
  let token: string | undefined;
  try {
    const passive = await sandbox.fetchAccountStatus(
      await request("status"),
      "role",
      "generation",
      Date.now() + 30_000,
    );
    expect(passive.status).toBe(200);
    await passive.body?.cancel();
    expect(await state()).toBeUndefined();
    const lease = await coordinator.acquire(
      crypto.randomUUID(),
      0,
      Date.now() + 30_000,
    );
    if (lease.status !== "acquired")
      throw new Error("Fixture admission failed");
    token = lease.token;
    const written = await sandbox.perform(token, "fetchAccounts", [
      await request("create"),
      "role",
      "generation",
      Date.now() + 30_000,
    ]);
    if (!(written instanceof Response))
      throw new Error("Fixture response missing");
    expect(written.status).toBe(200);
    await written.body?.cancel();
    expect(dispatches).toBe(2);
    expect(await state()).toMatchObject({ activityEpoch: 1 });
  } finally {
    if (token) await coordinator.release(token);
    for (const stub of [sandbox, coordinator, maintenance])
      await runInDurableObject(stub, async (_instance, ctx) => {
        await ctx.storage.deleteAlarm();
        await ctx.storage.deleteAll();
      });
  }
});
