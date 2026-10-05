import {
  createExecutionContext,
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { WorkspaceMaintenance } from "../../src/sandbox/maintenance.js";
import type {
  MaintenanceState,
  ProjectMaintenance,
} from "../../src/sandbox/project-maintenance.js";

const policy = DEFAULT_RUNTIME_CONFIG.maintenance;
it("the private maintenance binding rejects public selectors before DB or runtime work", async () => {
  // Direct owning entrypoint invocation avoids the pinned pool reporting expected
  // remote RPC rejections as unhandled errors, without suppressing any errors.
  const entrypoint = new WorkspaceMaintenance(createExecutionContext(), env);
  await expect(
    entrypoint.checkpoint("prj_invalid", newUuidV7()),
  ).rejects.toThrow("Invalid internal Project ID");
  await expect(
    entrypoint.checkpoint(newUuidV7(), "invalid-intent"),
  ).rejects.toThrow();
});
function requiredState(value: MaintenanceState | undefined): MaintenanceState {
  if (!value) throw new Error("maintenance state missing");
  return value;
}

const owned: ReturnType<typeof env.PROJECT_MAINTENANCE.getByName>[] = [];
function fixture() {
  const stub = env.PROJECT_MAINTENANCE.getByName(newUuidV7());
  owned.push(stub);
  return stub;
}
afterEach(async () => {
  for (const stub of owned.splice(0))
    await runInDurableObject(stub, async (_instance, state) => {
      await state.storage.deleteAll();
      await state.storage.deleteAlarm();
    });
});
const read = (stub: ReturnType<typeof fixture>) =>
  runInDurableObject(stub, async (_instance, state) => ({
    state: await state.storage.get<MaintenanceState>("maintenance"),
    alarm: await state.storage.getAlarm(),
  }));
async function makeDue(
  stub: ReturnType<typeof fixture>,
  trigger: "idle" | "max_age" = "idle",
) {
  await runInDurableObject(stub, async (_instance, state) => {
    const saved = await state.storage.get<MaintenanceState>("maintenance");
    if (!saved) throw new Error("state missing");
    if (saved.pendingCheckpoint) saved.pendingCheckpoint.retryAt = 0;
    else {
      saved.firstUncheckpointedAt =
        Date.now() - policy.maxUncheckpointedAgeMs - 1;
      saved.lastMutableActivityAt =
        trigger === "idle"
          ? Date.now() - policy.idleCheckpointDelayMs - 1
          : Date.now();
      if (trigger === "idle")
        saved.firstUncheckpointedAt = saved.lastMutableActivityAt;
    }
    await state.storage.put("maintenance", saved);
    // The helper delivers explicitly; keep provider wall-clock delivery out of the fixture.
    await state.storage.setAlarm(Date.now() + 3_600_000);
  });
}
async function bind(
  stub: ReturnType<typeof fixture>,
  checkpoint: (
    project: string,
    intent: string,
    instance: ProjectMaintenance,
    state: DurableObjectState,
    retire: boolean,
  ) => Promise<{ backgroundActive: boolean }>,
  retireCompute?: (
    project: string,
    intent: string,
    instance: ProjectMaintenance,
  ) => Promise<"retired" | "cold" | "busy" | "unknown">,
) {
  await runInDurableObject(stub, (instance, state) => {
    Reflect.set(instance, "env", {
      ...Reflect.get(instance, "env"),
      WORKSPACE_MAINTENANCE: {
        checkpoint: (project: string, intent: string, retire = false) =>
          checkpoint(project, intent, instance, state, retire),
        retire: (project: string, intent: string) => {
          if (!retireCompute) throw new Error("Unexpected retirement");
          return retireCompute(project, intent, instance);
        },
      },
    });
  });
}

it("persists activity and debounces idle without moving first-dirty/max-age across eviction", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const first = await read(stub);
  expect(first.state).toMatchObject({
    activityEpoch: 1,
    checkpointedEpoch: 0,
    pendingCheckpoint: null,
  });
  expect(first.alarm).toBe(
    requiredState(first.state).lastMutableActivityAt +
      policy.idleCheckpointDelayMs,
  );
  await runInDurableObject(stub, async (_instance, state) => {
    const saved = requiredState(first.state);
    saved.firstUncheckpointedAt =
      Date.now() - policy.maxUncheckpointedAgeMs + 5000;
    await state.storage.put("maintenance", saved);
  });
  const aged = requiredState((await read(stub)).state);
  await evictDurableObject(stub);
  await stub.markMutableActivity();
  const next = await read(stub);
  expect(next.state?.activityEpoch).toBe(2);
  expect(next.state?.firstUncheckpointedAt).toBe(aged.firstUncheckpointedAt);
  expect(next.alarm).toBe(
    (aged.firstUncheckpointedAt ?? NaN) + policy.maxUncheckpointedAgeMs,
  );
});

it.each(["idle", "max_age"] as const)(
  "checkpoints when %s is due, persisting intent and watchdog before RPC",
  async (trigger) => {
    const stub = fixture();
    await stub.markMutableActivity();
    await makeDue(stub, trigger);
    const checkpoint = vi.fn(
      async (
        _project: string,
        intent: string,
        _instance: ProjectMaintenance,
        state: DurableObjectState,
      ) => {
        const snapshot = {
          state: await state.storage.get<MaintenanceState>("maintenance"),
          alarm: await state.storage.getAlarm(),
        };
        expect(snapshot.state?.pendingCheckpoint).toMatchObject({
          intentId: intent,
          targetEpoch: 1,
          reason: trigger,
        });
        expect(snapshot.alarm).toBeGreaterThan(Date.now());
        return { backgroundActive: false };
      },
    );
    await bind(stub, checkpoint);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(checkpoint).toHaveBeenCalledTimes(1);
    await expect(checkpoint.mock.results[0]?.value).resolves.toEqual({
      backgroundActive: false,
    });
    expect(await read(stub)).toMatchObject({
      state: {
        activityEpoch: 1,
        checkpointedEpoch: 1,
        firstUncheckpointedAt: null,
        pendingCheckpoint: null,
      },
      alarm: null,
    });
    expect(await runDurableObjectAlarm(stub)).toBe(false);
  },
);

it("acknowledges only the target epoch when activity arrives during the checkpoint await", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeDue(stub);
  await bind(stub, async (_project, _intent, instance) => {
    await instance.markMutableActivity();
    await instance.markMutableActivity();
    return { backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state).toMatchObject({
    activityEpoch: 3,
    checkpointedEpoch: 1,
    pendingCheckpoint: null,
  });
  expect(saved.state?.firstUncheckpointedAt).not.toBeNull();
  expect(saved.alarm).toBe(
    requiredState(saved.state).lastMutableActivityAt +
      policy.idleCheckpointDelayMs,
  );
});

it("reuses the pending intent after lost response, six failures and eviction without false clean state", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeDue(stub);
  const intents: string[] = [];
  const fail = async (_project: string, intent: string) => {
    intents.push(intent);
    throw new Error("committed response lost / checkpoint unavailable");
  };
  await bind(stub, fail);
  for (let attempt = 0; attempt < 7; attempt++) {
    await runDurableObjectAlarm(stub);
    const snapshot = await read(stub);
    expect(snapshot.state?.checkpointedEpoch).toBe(0);
    expect(snapshot.state?.pendingCheckpoint?.intentId).toBe(intents[0]);
    expect(snapshot.alarm).toBeGreaterThan(Date.now());
    await evictDurableObject(stub);
    await makeDue(stub);
    await bind(stub, fail);
  }
  await bind(stub, async (_project, intent) => {
    intents.push(intent);
    return { backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  expect(new Set(intents).size).toBe(1);
  expect((await read(stub)).state?.checkpointedEpoch).toBe(1);
});

it("continues bounded automatic checkpoint intervals while customer background compute is active", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeDue(stub);
  await bind(stub, async () => ({ backgroundActive: true }));
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state).toMatchObject({
    activityEpoch: 2,
    checkpointedEpoch: 1,
    pendingCheckpoint: null,
  });
  expect(saved.alarm).toBe(
    requiredState(saved.state).lastMutableActivityAt +
      policy.idleCheckpointDelayMs,
  );
});

it("an early or duplicate alarm preserves the deadline without invoking checkpoint", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const checkpoint = vi.fn(async () => ({ backgroundActive: false }));
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).not.toHaveBeenCalled();
  expect((await read(stub)).state?.checkpointedEpoch).toBe(0);
  expect((await read(stub)).alarm).toBeGreaterThan(Date.now());
});

async function makeRetirementDue(
  stub: ReturnType<typeof fixture>,
  clean = false,
) {
  await runInDurableObject(stub, async (_instance, state) => {
    const saved = requiredState(
      await state.storage.get<MaintenanceState>("maintenance"),
    );
    saved.lastActivityAt = Date.now() - policy.idleRetirementDelayMs - 1;
    saved.lastMutableActivityAt = saved.lastActivityAt;
    saved.firstUncheckpointedAt = clean ? null : saved.lastActivityAt;
    if (clean) saved.checkpointedEpoch = saved.activityEpoch;
    saved.lastRetirement = undefined;
    if (saved.pendingCheckpoint) saved.pendingCheckpoint.retryAt = 0;
    if (saved.pendingRetirement) saved.pendingRetirement.retryAt = 0;
    await state.storage.put("maintenance", saved);
    await state.storage.setAlarm(Date.now() + 3_600_000);
  });
}

it("idle dirty compute is covered before final retirement permission and stops scheduling after retirement", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, async (_project, intent, instance, _state, retire) => {
    expect(retire).toBe(true);
    expect(await instance.retirementAllowed(intent)).toBe(false);
    expect(await instance.coverIdleCheckpoint(intent)).toBe(true);
    expect(await instance.retirementAllowed(intent)).toBe(true);
    return { backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state?.activityEpoch).toBe(saved.state?.checkpointedEpoch);
  expect(saved.state?.pendingCheckpoint).toBeNull();
  expect(saved.alarm).toBeNull();
});

it.each(["during_checkpoint", "after_coverage"])(
  "new activity %s prevents idle retirement",
  async (phase) => {
    const stub = fixture();
    await stub.markMutableActivity();
    await makeRetirementDue(stub);
    await bind(stub, async (_project, intent, instance) => {
      if (phase === "during_checkpoint") await instance.markMutableActivity();
      expect(await instance.coverIdleCheckpoint(intent)).toBe(
        phase !== "during_checkpoint",
      );
      if (phase === "after_coverage") await instance.markMutableActivity();
      expect(await instance.retirementAllowed(intent)).toBe(false);
      return { backgroundActive: true };
    });
    await runDurableObjectAlarm(stub);
    const saved = await read(stub);
    expect(saved.state?.activityEpoch).toBeGreaterThan(
      saved.state?.checkpointedEpoch ?? 0,
    );
    expect(saved.alarm).toBeGreaterThan(Date.now());
  },
);

it("synthetic background intervals cannot postpone the real activity retirement deadline", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const initial = requiredState((await read(stub)).state).lastActivityAt;
  await makeDue(stub);
  await bind(stub, async () => ({ backgroundActive: true }));
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.lastActivityAt).toBe(initial);
  await makeRetirementDue(stub);
  await bind(stub, async (_project, intent, instance, _state, retire) => {
    expect(retire).toBe(true);
    expect(await instance.coverIdleCheckpoint(intent)).toBe(true);
    return { backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).alarm).toBeNull();
});

it("clean idle compute retires without another checkpoint and preserves an uncertain identity through eviction", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub, true);
  const checkpoint = vi.fn(async () => ({ backgroundActive: true }));
  const intents: string[] = [];
  const unknown = async (
    _project: string,
    intent: string,
    instance: ProjectMaintenance,
  ) => {
    intents.push(intent);
    expect(await instance.retirementAllowed(intent)).toBe(true);
    return "unknown" as const;
  };
  await bind(stub, checkpoint, unknown);
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.pendingRetirement?.intentId).toBe(
    intents[0],
  );
  await evictDurableObject(stub);
  await makeRetirementDue(stub, true);
  await bind(stub, checkpoint, async (_project, intent) => {
    intents.push(intent);
    return "retired";
  });
  await runDurableObjectAlarm(stub);
  expect(checkpoint).not.toHaveBeenCalled();
  expect(new Set(intents).size).toBe(1);
  expect((await read(stub)).state?.lastRetirement).toBe("retired");
  expect((await read(stub)).alarm).toBeNull();
});

it("a failed idle checkpoint retains dirty state and cannot authorize destruction", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  let intent = "";
  await bind(stub, async (_project, id, instance) => {
    intent = id;
    expect(await instance.retirementAllowed(id)).toBe(false);
    throw new Error("checkpoint unknown");
  });
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.checkpointedEpoch).toBe(0);
  expect(await stub.retirementAllowed(intent)).toBe(false);
});

it("a persisted retirement veto survives response loss and eviction before ready-intent replay", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  let original = "";
  await bind(stub, async (_project, intent, instance, _state, retire) => {
    original = intent;
    expect(retire).toBe(true);
    await instance.deferIdleRetirement(intent);
    throw new Error("checkpoint committed and writers resumed; response lost");
  });
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.pendingCheckpoint?.retire).toBe(false);
  await evictDurableObject(stub);
  await makeRetirementDue(stub);
  await bind(stub, async (_project, intent, instance, _state, retire) => {
    expect(intent).toBe(original);
    expect(retire).toBe(false);
    expect(await instance.coverIdleCheckpoint(intent)).toBe(false);
    expect(await instance.retirementAllowed(intent)).toBe(false);
    return { backgroundActive: true };
  });
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state?.pendingCheckpoint).toBeNull();
  expect(saved.state?.activityEpoch).toBeGreaterThan(
    saved.state?.checkpointedEpoch ?? 0,
  );
  expect(saved.alarm).toBeGreaterThan(Date.now());
});
