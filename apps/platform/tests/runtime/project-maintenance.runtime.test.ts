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
import { VibeEasyError } from "../../src/errors.js";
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

it("454-B/D: pre-effect failures back off across eviction and recover the same intent", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const intents: string[] = [];
  const fail = async (
    _project: string,
    intent: string,
  ): Promise<AutomaticCheckpointResult> => {
    intents.push(intent);
    return {
      outcome: "retryable",
      failure: new Error("distinct_pre_effect_database_failure"),
    };
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    await bind(stub, fail);
    const before = Date.now();
    await runDurableObjectAlarm(stub);
    const snapshot = await read(stub);
    expect(snapshot.state?.checkpointedEpoch).toBe(0);
    expect(snapshot.state?.pendingCheckpoint?.intentId).toBe(intents[0]);
    expect(snapshot.state?.scheduling).toMatchObject({
      status: "backoff",
      attempts: attempt,
      failures: attempt,
    });
    expect(snapshot.alarm).toBeGreaterThanOrEqual(
      before + policy.alarmRetryDelayMs * 2 ** (attempt - 1),
    );
    await evictDurableObject(stub);
    await makeRetirementDue(stub);
  }
  await bind(stub, async (_project, intent) => {
    intents.push(intent);
    return { outcome: "checkpointed", backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  expect(new Set(intents).size).toBe(1);
  expect((await read(stub)).state?.checkpointedEpoch).toBe(1);
  expect((await read(stub)).state?.scheduling).toBeUndefined();
});

it("454-B/E: finite transient budget and first failure survive new activity and duplicate alarms", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  const checkpoint = vi.fn(
    async (): Promise<AutomaticCheckpointResult> => ({
      outcome: "retryable",
      failure: new Error("distinct_budget_failure"),
    }),
  );
  let first: unknown;
  for (let attempt = 1; attempt <= policy.transientFailureLimit; attempt++) {
    await makeRetirementDue(stub);
    await bind(stub, checkpoint);
    await runDurableObjectAlarm(stub);
    const snapshot = await read(stub);
    first ??= snapshot.state?.scheduling?.firstFailure;
    expect(snapshot.state?.scheduling?.firstFailure).toEqual(first);
    expect(snapshot.state?.scheduling?.failures).toBe(attempt);
    await evictDurableObject(stub);
    await stub.markMutableActivity();
  }
  expect((await read(stub)).state?.scheduling).toMatchObject({
    status: "blocked",
    reason: "transient_budget_exhausted",
    nextAction: "inspect_exact_intent",
  });
  await bind(stub, checkpoint);
  for (let duplicate = 0; duplicate < 3; duplicate++) {
    await makeRetirementDue(stub);
    await runDurableObjectAlarm(stub);
  }
  expect(checkpoint).toHaveBeenCalledTimes(policy.transientFailureLimit);
  expect((await read(stub)).alarm).toBeNull();
  expect((await read(stub)).state?.checkpointedEpoch).toBe(0);
  expect((await read(stub)).state?.firstUncheckpointedAt).not.toBeNull();
});

it.each([
  "workspace.source_continuity_unknown",
  "workspace.recovery_required",
  "project.archived",
  "project.not_found",
] as const)(
  "454-A/G: %s blocks without discarding intent or resuming on activity",
  async (code) => {
    const stub = fixture();
    await stub.markMutableActivity();
    await makeRetirementDue(stub);
    const checkpoint = vi.fn(async (): Promise<AutomaticCheckpointResult> => {
      if (code === "project.archived" || code === "project.not_found")
        throw new VibeEasyError(code);
      throw new VibeEasyError(code, {
        cause: new Error("distinct_retained_fence"),
      });
    });
    await bind(stub, checkpoint);
    await runDurableObjectAlarm(stub);
    const initial = requiredState((await read(stub)).state);
    expect(initial.scheduling).toMatchObject({
      status: "blocked",
      reason: code,
      failures: 1,
    });
    expect(initial.scheduling?.firstFailure?.errorId).toBeTruthy();
    await evictDurableObject(stub);
    await stub.markMutableActivity();
    await bind(stub, checkpoint);
    for (let duplicate = 0; duplicate < 3; duplicate++) {
      await makeRetirementDue(stub);
      await runDurableObjectAlarm(stub);
    }
    const retained = requiredState((await read(stub)).state);
    expect(checkpoint).toHaveBeenCalledOnce();
    expect(retained.pendingCheckpoint?.intentId).toBe(
      initial.pendingCheckpoint?.intentId,
    );
    expect(retained.scheduling).toEqual(initial.scheduling);
    expect(retained.checkpointedEpoch).toBe(0);
    expect(retained.firstUncheckpointedAt).not.toBeNull();
    expect((await read(stub)).alarm).toBeNull();
  },
);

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

it("a settled availability veto after a pre-effect failure preserves the same intent across eviction and new activity", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  let original = "";
  await bind(stub, async (_project, intent) => {
    original = intent;
    return {
      outcome: "retryable",
      failure: new Error("checkpoint admission unavailable"),
    };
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

it("454-C: uncertain clean retirement blocks across eviction without replay or checkpoint", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub, true);
  const checkpoint = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: false,
  }));
  const retire = vi.fn(async () => "unknown" as const);
  await bind(stub, checkpoint, retire);
  await runDurableObjectAlarm(stub);
  const initial = requiredState((await read(stub)).state);
  expect(initial.pendingRetirement).toBeDefined();
  expect(initial.scheduling?.status).toBe("blocked");
  await evictDurableObject(stub);
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, checkpoint, retire);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).not.toHaveBeenCalled();
  expect(retire).toHaveBeenCalledOnce();
  expect((await read(stub)).state?.pendingRetirement?.intentId).toBe(
    initial.pendingRetirement?.intentId,
  );
  expect((await read(stub)).state?.firstUncheckpointedAt).not.toBeNull();
  expect((await read(stub)).alarm).toBeNull();
});

it.each(["retired", "cold"] as const)(
  "clean idle compute settles %s without checkpoint",
  async (outcome) => {
    const stub = fixture();
    await stub.markMutableActivity();
    await makeRetirementDue(stub, true);
    const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
    await bind(stub, checkpoint, async () => outcome);
    await runDurableObjectAlarm(stub);
    expect(checkpoint).not.toHaveBeenCalled();
    expect((await read(stub)).state?.lastRetirement).toBe(outcome);
    expect((await read(stub)).alarm).toBeNull();
  },
);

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

it("454-C: persisted retirement veto and dirty coverage survive unknown response without replay", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  let original = "";
  await bind(stub, async (_project, intent, instance) => {
    original = intent;
    await instance.deferIdleRetirement(intent);
    throw new Error("checkpoint committed and writers resumed; response lost");
  });
  await runDurableObjectAlarm(stub);
  await evictDurableObject(stub);
  await makeRetirementDue(stub);
  const replay = vi.fn(async () => ({
    outcome: "checkpointed" as const,
    backgroundActive: true,
  }));
  await bind(stub, replay);
  await runDurableObjectAlarm(stub);
  expect(replay).not.toHaveBeenCalled();
  const saved = await read(stub);
  expect(saved.state?.pendingCheckpoint).toMatchObject({
    intentId: original,
    retire: false,
  });
  expect(saved.state?.firstUncheckpointedAt).not.toBeNull();
  expect(saved.alarm).toBeNull();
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
  expect(records).toHaveLength(2);
  expect((await read(first)).state?.pendingCheckpoint?.intentId).toBe(original);
  expect((await read(first)).state?.scheduling?.firstFailure?.errorId).toBe(
    records[0]?.error_id,
  );
  expect((await read(first)).alarm).toBeNull();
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
    expect((await read(stub)).alarm).toBeNull();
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
  expect((await read(stub)).alarm).toBeNull();
});

it("the actual binding entrypoint preserves pre-effect failure frames and intent in its typed RPC result", async () => {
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
    const result = await entrypoint.checkpoint(projectId, intentId);
    expect(result.outcome).toBe("retryable");
    if (result.outcome === "retryable") rejection = result.failure;
  } catch (cause) {
    rejection = cause;
  }
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    operation_id: intentId,
    project_id: formatProjectId(projectId),
    phase: "maintenance.checkpoint_pre_effect",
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

it.each(["legacy", "in_flight"] as const)(
  "454-D: %s pending state blocks without replay and preserves all old fields",
  async (shape) => {
    const stub = fixture();
    await stub.markMutableActivity();
    const intentId = newUuidV7();
    await runInDurableObject(stub, async (_instance, state) => {
      const saved = requiredState(
        await state.storage.get<MaintenanceState>("maintenance"),
      );
      saved.pendingCheckpoint = {
        intentId,
        targetEpoch: 1,
        reason: "max_age",
        retryAt: 0,
        newerActivityAt: null,
        retire: false,
      };
      if (shape === "in_flight")
        saved.scheduling = {
          intentId,
          status: "in_flight",
          attempts: 2,
          failures: 1,
        };
      await state.storage.put("maintenance", saved);
    });
    await evictDurableObject(stub);
    await makeRetirementDue(stub);
    const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
    await bind(stub, checkpoint);
    await runDurableObjectAlarm(stub);
    const saved = requiredState((await read(stub)).state);
    expect(checkpoint).not.toHaveBeenCalled();
    expect(saved.pendingCheckpoint).toMatchObject({
      intentId,
      targetEpoch: 1,
      reason: "max_age",
      retire: false,
    });
    expect(saved.scheduling).toMatchObject({
      status: "blocked",
      attempts: shape === "legacy" ? 0 : 2,
      reason:
        shape === "legacy" ? "legacy_pending_unknown" : "response_unknown",
    });
    expect(saved.scheduling?.firstFailure?.errorId).toBeTruthy();
    expect(saved.checkpointedEpoch).toBe(0);
    expect((await read(stub)).alarm).toBeNull();
  },
);

it("454-C: unknown capture with failed observation retains both causes and never replays", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(async (): Promise<AutomaticCheckpointResult> => {
    throw new AggregateError(
      [
        new Error("distinct_capture_response_lost token=454-secret-canary"),
        new Error("distinct_exact_receipt_observation_failed"),
      ],
      "capture_and_observation_unknown",
    );
  });
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  await evictDurableObject(stub);
  await makeRetirementDue(stub);
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledOnce();
  expect(records).toHaveLength(1);
  expect(JSON.stringify(records)).toContain("distinct_capture_response_lost");
  expect(JSON.stringify(records)).toContain(
    "distinct_exact_receipt_observation_failed",
  );
  expect(JSON.stringify(records)).not.toContain("454-secret-canary");
  expect((await read(stub)).state?.scheduling).toMatchObject({
    status: "blocked",
    firstFailure: { errorId: records[0]?.error_id },
  });
});

it("454-F: initial admission storage failure captures the original and never invokes checkpoint", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
  await bind(stub, checkpoint);
  await runInDurableObject(stub, async (instance, state) => {
    vi.spyOn(state.storage, "transaction").mockRejectedValueOnce(
      new TypeError("distinct_initial_storage_failure", {
        cause: new Error("distinct_initial_storage_root"),
      }),
    );
    await expect(instance.alarm()).rejects.toThrow(
      "distinct_initial_storage_failure",
    );
  });
  expect(checkpoint).not.toHaveBeenCalled();
  expect(records).toHaveLength(1);
  expect(records[0]?.phase).toBe("maintenance.initialize");
  expect(JSON.stringify(records)).toContain("distinct_initial_storage_root");
  expect((await read(stub)).state?.pendingCheckpoint).toBeNull();
  // A provider retry after failed admission is safe: no checkpoint was invoked.
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledOnce();
});

it("454-F: failed completion scheduling rolls back coverage and blocks a second capture", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(
    async (
      _project: string,
      _intent: string,
      _instance: ProjectMaintenance,
      state: DurableObjectState,
    ): Promise<AutomaticCheckpointResult> => {
      // Fail the actual transactional completion alarm operation after its put.
      const transaction = state.storage.transaction.bind(state.storage);
      vi.spyOn(state.storage, "transaction").mockImplementationOnce((closure) =>
        transaction(async (tx) => {
          const failure = vi
            .spyOn(tx, "deleteAlarm")
            .mockRejectedValueOnce(
              new Error("distinct_completion_schedule_failure"),
            );
          try {
            return await closure(tx);
          } finally {
            failure.mockRestore();
          }
        }),
      );
      return { outcome: "checkpointed", backgroundActive: false };
    },
  );
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state).toMatchObject({
    checkpointedEpoch: 0,
    scheduling: {
      status: "blocked",
      lastFailure: { phase: "maintenance.checkpoint_persist" },
    },
  });
  await evictDurableObject(stub);
  await makeRetirementDue(stub);
  await bind(stub, checkpoint);
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledOnce();
  expect((await read(stub)).state?.pendingCheckpoint).not.toBeNull();
});

it("454-G: a settled busy veto can resolve safely without spending failure budget", async () => {
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  await bind(stub, async () => ({ outcome: "deferred" }));
  await runDurableObjectAlarm(stub);
  const initial = requiredState((await read(stub)).state);
  expect(initial.scheduling).toMatchObject({ status: "waiting", failures: 0 });
  await evictDurableObject(stub);
  await makeRetirementDue(stub);
  await bind(stub, async (_project, intent) => {
    expect(intent).toBe(initial.pendingCheckpoint?.intentId);
    return { outcome: "checkpointed", backgroundActive: false };
  });
  await runDurableObjectAlarm(stub);
  expect((await read(stub)).state?.checkpointedEpoch).toBe(1);
  expect((await read(stub)).alarm).toBeNull();
});

it("454-F: configuration failure retains original evidence before admission and safely recovers", async () => {
  const records: Record<string, unknown>[] = [];
  vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  const stub = fixture();
  await stub.markMutableActivity();
  await makeRetirementDue(stub);
  const checkpoint = vi.fn(async () => ({ outcome: "deferred" as const }));
  await bind(stub, checkpoint);
  await runInDurableObject(stub, async (instance) => {
    const original = Reflect.get(instance, "env");
    const failure = new TypeError("distinct_initial_config_failure", {
      cause: new Error("distinct_config_root"),
    });
    Reflect.set(
      instance,
      "env",
      Object.defineProperty({ ...original }, "RUNTIME_CONFIG", {
        get() {
          throw failure;
        },
      }),
    );
    try {
      await expect(instance.alarm()).rejects.toBe(failure);
    } finally {
      Reflect.set(instance, "env", original);
    }
  });
  expect(checkpoint).not.toHaveBeenCalled();
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({
    phase: "maintenance.initialize",
    project_id: formatProjectId(stub.id.name ?? ""),
  });
  expect(JSON.stringify(records)).toContain("distinct_config_root");
  expect((await read(stub)).state?.pendingCheckpoint).toBeNull();
  await runDurableObjectAlarm(stub);
  expect(checkpoint).toHaveBeenCalledOnce();
});
