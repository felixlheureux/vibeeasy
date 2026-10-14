import {
  createExecutionContext,
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { formatProjectId, newUuidV7 } from "@vibeeasy/contracts";
import { afterEach, expect, it, vi } from "vitest";
import type { AutomaticCheckpointResult } from "../../src/ide/automatic-checkpoint.js";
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
async function bind(
  stub: ReturnType<typeof fixture>,
  checkpoint: (
    project: string,
    intent: string,
    instance: ProjectMaintenance,
    state: DurableObjectState,
    retire: boolean,
  ) => Promise<AutomaticCheckpointResult>,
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

it("activity schedules only idle retirement across dirty age, continued activity and eviction", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const first = await read(stub);
  expect(first.state).toMatchObject({
    activityEpoch: 1,
    checkpointedEpoch: 0,
    pendingCheckpoint: null,
  });
  expect(first.alarm).toBe(
    (requiredState(first.state).lastActivityAt ?? NaN) +
      policy.idleRetirementDelayMs,
  );
  const checkpoint = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: false,
  }));
  for (const elapsed of [30_000, 60_000]) {
    await runInDurableObject(stub, async (_instance, state) => {
      const saved = requiredState(
        await state.storage.get<MaintenanceState>("maintenance"),
      );
      saved.firstUncheckpointedAt = Date.now() - elapsed;
      saved.lastActivityAt = saved.firstUncheckpointedAt;
      saved.lastMutableActivityAt = saved.firstUncheckpointedAt;
      await state.storage.put("maintenance", saved);
      await state.storage.setAlarm(Date.now() + 3_600_000);
    });
    await bind(stub, checkpoint);
    await runDurableObjectAlarm(stub);
    expect(checkpoint).not.toHaveBeenCalled();
    expect((await read(stub)).state?.pendingCheckpoint).toBeNull();
  }
  const aged = requiredState((await read(stub)).state);
  await evictDurableObject(stub);
  await stub.markMutableActivity();
  const next = await read(stub);
  expect(next.state?.activityEpoch).toBe(2);
  expect(next.state?.firstUncheckpointedAt).toBe(aged.firstUncheckpointedAt);
  expect(next.alarm).toBe(
    (requiredState(next.state).lastActivityAt ?? NaN) +
      policy.idleRetirementDelayMs,
  );
});

it("dirty retirement persists its exact intent and watchdog before checkpoint RPC", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(
    async (
      _project: string,
      intent: string,
      _instance: ProjectMaintenance,
      state: DurableObjectState,
      retire: boolean,
    ) => {
      expect(retire).toBe(true);
      expect(await state.storage.get("maintenance")).toMatchObject({
        pendingCheckpoint: {
          intentId: intent,
          targetEpoch: 1,
          reason: "retirement",
          retire: true,
        },
      });
      expect(await state.storage.getAlarm()).toBeGreaterThan(Date.now());
      return { outcome: "checkpointed" as const, backgroundActive: false };
    },
  );
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledOnce();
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
});

it("acknowledges only the target epoch when activity arrives during the checkpoint await", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, async (_project, _intent, instance) => {
    await instance.markMutableActivity();
    await instance.markMutableActivity();
    return { outcome: "checkpointed" as const, backgroundActive: false };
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
      policy.idleRetirementDelayMs,
  );
});

it("reuses the pending intent after lost response, six failures and eviction without false clean state", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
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
    await makeRetirementDue(stub);
    await bind(stub, fail);
  }
  await bind(stub, async (_project, intent) => {
    intents.push(intent);
    return { outcome: "checkpointed" as const, backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  expect(new Set(intents).size).toBe(1);
  expect((await read(stub)).state?.checkpointedEpoch).toBe(1);
});

it("physical availability veto defers retirement without covering an epoch or reporting a checkpoint", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state).toMatchObject({
    activityEpoch: 1,
    checkpointedEpoch: 0,
    pendingCheckpoint: { retire: true, deferred: true },
  });
  expect(saved.state?.firstUncheckpointedAt).not.toBeNull();
  expect(saved.alarm).toBeGreaterThan(Date.now());
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledTimes(1);
});

it("an availability veto after a lost checkpoint response preserves the same intent across eviction and new activity", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  let original = "";
  await bind(stub, async (_project, intent) => {
    original = intent;
    throw new Error("checkpoint response unknown");
  });
  await runDurableObjectAlarm(stub);
  await makeRetirementDue(stub);
  await bind(stub, async (_project, intent) => {
    expect(intent).toBe(original);
    return { outcome: "deferred" as const };
  });
  await runDurableObjectAlarm(stub);
  await evictDurableObject(stub);
  await stub.markMutableActivity();
  const saved = await read(stub);
  expect(saved.state?.pendingCheckpoint).toMatchObject({
    intentId: original,
    targetEpoch: 1,
    deferred: true,
  });
  expect(saved.state?.checkpointedEpoch).toBe(0);
  expect(saved.alarm).toBe(
    (saved.state?.lastActivityAt ?? NaN) + policy.idleRetirementDelayMs,
  );
  const replay = vi.fn(async (_project: string, intent: string) => {
    expect(intent).toBe(original);
    return { outcome: "checkpointed" as const, backgroundActive: true };
  });
  await bind(stub, replay);
  await runDurableObjectAlarm(stub);
  expect(replay).not.toHaveBeenCalled();
  await makeRetirementDue(stub);
  await runDurableObjectAlarm(stub);
  expect(replay).toHaveBeenCalledOnce();
  const completed = await read(stub);
  expect(completed.state?.checkpointedEpoch).toBe(1);
  expect(completed.state?.activityEpoch).toBeGreaterThan(1);
  expect(completed.state?.firstUncheckpointedAt).not.toBeNull();
});

it("an early or duplicate alarm preserves the deadline without invoking checkpoint", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const checkpoint = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: false,
  }));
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
    return { outcome: "checkpointed" as const, backgroundActive: false };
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
      return { outcome: "checkpointed" as const, backgroundActive: true };
    });
    await runDurableObjectAlarm(stub);
    const saved = await read(stub);
    expect(saved.state?.activityEpoch).toBeGreaterThan(
      saved.state?.checkpointedEpoch ?? 0,
    );
    expect(saved.alarm).toBeGreaterThan(Date.now());
  },
);

it("resumed background writers remain dirty and schedule a bounded retirement retry", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const initial = requiredState((await read(stub)).state).lastActivityAt;
  await bind(stub, async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: true,
  }));
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.lastActivityAt).toBe(initial);
  const saved = await read(stub);
  expect(saved.state?.activityEpoch).toBe(saved.state?.checkpointedEpoch);
  expect(saved.state?.firstUncheckpointedAt).not.toBeNull();
  expect(saved.alarm).toBeGreaterThan(Date.now());
  const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).not.toHaveBeenCalled();
});

it("clean idle compute retires without another checkpoint and preserves an uncertain identity through eviction", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub, true);
  const checkpoint = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: true,
  }));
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

it("new dirtiness cannot replace an uncertain clean-retirement intent with a checkpoint", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub, true);
  const checkpoint = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: false,
  }));
  let original = "";
  await bind(stub, checkpoint, async (_project, intent) => {
    original = intent;
    return "unknown";
  });
  await runDurableObjectAlarm(stub);
  await evictDurableObject(stub);
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, checkpoint, async (_project, intent, instance) => {
    expect(intent).toBe(original);
    expect(await instance.retirementAllowed(intent)).toBe(false);
    return "unknown";
  });
  await runDurableObjectAlarm(stub);
  expect(checkpoint).not.toHaveBeenCalled();
  expect((await read(stub)).state?.pendingRetirement?.intentId).toBe(original);
  expect((await read(stub)).state?.firstUncheckpointedAt).not.toBeNull();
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
    return { outcome: "checkpointed" as const, backgroundActive: true };
  });
  await runDurableObjectAlarm(stub);
  const saved = await read(stub);
  expect(saved.state?.pendingCheckpoint).toBeNull();
  expect(saved.state?.firstUncheckpointedAt).not.toBeNull();
  expect(saved.alarm).toBeGreaterThan(Date.now());
});

it("retains checkpoint observation evidence and intent across later attempts with isolated Project correlation", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const first = fixture(),
    second = fixture();
  for (const stub of [first, second]) {
    await stub.markMutableActivity();
    await makeRetirementDue(stub);
    await bind(stub, async () => {
      throw new TypeError(
        "distinct_checkpoint_observation token=maintenance-secret-canary",
        { cause: new Error("distinct_observation_root") },
      );
    });
  }
  await Promise.all([
    runDurableObjectAlarm(first),
    runDurableObjectAlarm(second),
  ]);
  expect(records).toHaveLength(2);
  for (const stub of [first, second]) {
    const saved = requiredState((await read(stub)).state);
    const record = records.find(
      (r) => r.project_id === formatProjectId(stub.id.name ?? ""),
    );
    expect(record).toMatchObject({
      operation_id: saved.pendingCheckpoint?.intentId,
      phase: "maintenance.checkpoint",
    });
    expect(JSON.stringify(record)).toContain("distinct_observation_root");
    expect(JSON.stringify(record)).toContain(
      "project-maintenance.runtime.test",
    );
    expect(JSON.stringify(record)).not.toContain("maintenance-secret-canary");
    expect(saved.checkpointedEpoch).toBe(0);
    expect(saved.firstUncheckpointedAt).not.toBeNull();
  }
  const original = (await read(first)).state?.pendingCheckpoint?.intentId;
  await makeRetirementDue(first);
  await runDurableObjectAlarm(first);
  expect(records).toHaveLength(3);
  expect(records[2]?.operation_id).toBe(original);
  expect(records[2]?.error_id).not.toBe(records[0]?.error_id);
  expect(records[2]?.trace_id).not.toBe(records[0]?.trace_id);
});

it("keeps maintenance primary and failed reschedule evidence without falsely acknowledging dirty state", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, async (_project, _intent, _instance, state) => {
    vi.spyOn(state.storage, "transaction").mockRejectedValueOnce(
      new Error("distinct_reschedule_storage_failure"),
    );
    throw new Error("distinct_primary_maintenance_failure");
  });
  // Catch in the actual DO invocation so the runtime test pool does not turn
  // the intentionally rejected alarm into an unhandled RPC error.
  await runInDurableObject(stub, async (instance) => {
    await expect(instance.alarm()).rejects.toMatchObject({
      message: "maintenance_reschedule_failed",
      cause: { message: "distinct_primary_maintenance_failure" },
      errors: [
        { message: "distinct_primary_maintenance_failure" },
        { message: "distinct_reschedule_storage_failure" },
      ],
    });
  });
  expect(records).toHaveLength(2);
  expect(records[0]).toMatchObject({
    phase: "maintenance.checkpoint",
    "exception.message": "distinct_primary_maintenance_failure",
  });
  expect(records[1]).toMatchObject({
    phase: "maintenance.reschedule",
    "exception.message": "distinct_reschedule_storage_failure",
    operation_id: records[0]?.operation_id,
  });
  expect((await read(stub)).state).toMatchObject({
    checkpointedEpoch: 0,
    pendingCheckpoint: { intentId: records[0]?.operation_id },
  });
  expect((await read(stub)).alarm).toBeGreaterThan(Date.now());
});

it("settles the real Sentry SDK rejection using DurableObjectState lifetime while retaining the alarm intent", async () => {
  const outbound = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response("unavailable", { status: 503 }));
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  vi.spyOn(console, "warn").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  try {
    await stub.markMutableActivity();
    await makeRetirementDue(stub);
    await bind(stub, async () => {
      throw new Error("distinct_alarm_sdk_failure");
    });
    await runInDurableObject(stub, (instance) => {
      Reflect.set(instance, "env", {
        ...Reflect.get(instance, "env"),
        SENTRY_PLATFORM_DSN: "https://public@diagnostic.invalid/1",
        VIBEEASY_RELEASE: "447-local-do",
      });
    });
    await runDurableObjectAlarm(stub);
    await expect
      .poll(() => records.some((r) => r.event === "telemetry.delivery_failed"))
      .toBe(true);
    expect(outbound).toHaveBeenCalledOnce();
    expect(JSON.stringify(outbound.mock.calls)).toContain(
      "distinct_alarm_sdk_failure",
    );
    expect(records.find((r) => r.event === "platform.error")).toMatchObject({
      phase: "maintenance.checkpoint",
      release: "447-local-do",
      "exception.message": "distinct_alarm_sdk_failure",
    });
    expect((await read(stub)).state?.checkpointedEpoch).toBe(0);
    expect((await read(stub)).state?.pendingCheckpoint).not.toBeNull();
    expect((await read(stub)).alarm).toBeGreaterThan(Date.now());
  } finally {
    outbound.mockRestore();
  }
});

it("captures retirement observation rejection without clearing its retained intent or claiming retirement", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub, true);
  await bind(
    stub,
    async () => {
      throw new Error("unexpected checkpoint");
    },
    async () => {
      throw new Error("distinct_retirement_observation");
    },
  );
  await runDurableObjectAlarm(stub);
  const saved = requiredState((await read(stub)).state);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    phase: "maintenance.retire",
    operation_id: saved.pendingRetirement?.intentId,
    "exception.message": "distinct_retirement_observation",
  });
  expect(saved.pendingRetirement).toBeDefined();
  expect(saved.lastRetirement).toBeUndefined();
  expect((await read(stub)).alarm).toBeGreaterThan(Date.now());
});

it("the actual binding entrypoint preserves checkpoint failure frames and intent before its RPC rejection", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const projectId = newUuidV7(),
    intentId = newUuidV7();
  const entrypoint = new WorkspaceMaintenance(createExecutionContext(), env);
  Reflect.set(entrypoint, "env", {
    ...env,
    PROJECT_COORDINATOR: {
      idFromName: () => projectId,
      get: () => ({
        queueEpoch: async () => {
          throw new TypeError("distinct_maintenance_admission", {
            cause: new Error("distinct_maintenance_provider_root"),
          });
        },
      }),
    },
  });
  let rejection: unknown;
  try {
    await entrypoint.checkpoint(projectId, intentId);
  } catch (cause) {
    rejection = cause;
  }
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    operation_id: intentId,
    project_id: formatProjectId(projectId),
    phase: "maintenance.checkpoint",
  });
  expect(JSON.stringify(records[0])).toContain(
    "distinct_maintenance_provider_root",
  );
  expect(rejection).toMatchObject({
    nativeOrigin: { status: "emitted", error_id: records[0]?.error_id },
    cause: {
      message: "distinct_maintenance_admission",
      cause: { message: "distinct_maintenance_provider_root" },
    },
  });
});
