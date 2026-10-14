import { PROJECT_SANDBOX_POLICY } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  WorkerEntrypoint: class {},
  DurableObject: class {
    constructor(
      protected ctx: unknown,
      protected env: unknown,
    ) {}
  },
}));

import { projectPrivateError } from "../errors.js";
import { projectOperations } from "../ide/project-operation.js";
import { nativeAdmissions } from "./native-admission.js";
import { NATIVE_OPERATIONS } from "./native-io.js";
import { ProjectSandbox } from "./project-sandbox.js";
import { getProjectSandbox } from "./runtime.js";
import { WorkspaceManager } from "./workspace.js";

function fixture(running = false) {
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  type TestStorage = {
    get(key: string): Promise<unknown>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<boolean>;
    setAlarm(time: number): Promise<void>;
    deleteAlarm(): Promise<void>;
    transaction<T>(action: (store: TestStorage) => Promise<T>): Promise<T>;
  };
  const storage: TestStorage = {
    get: async (key: string) => data.get(key),
    put: async (key: string, value: unknown) => {
      data.set(key, value);
    },
    delete: async (key: string) => data.delete(key),
    setAlarm: async (time: number) => {
      alarm = time;
    },
    deleteAlarm: async () => {
      alarm = null;
    },
    transaction: async <T>(
      action: (store: TestStorage) => Promise<T>,
    ): Promise<T> => action(storage),
  };
  const container = {
    running,
    images: { project: "image@sha256:verified" },
    start: vi.fn(() => {
      container.running = true;
    }),
    exec: vi.fn(async () => ({ exitCode: Promise.resolve(0) })),
    interceptOutboundHttp: vi.fn(async () => {}),
    getTcpPort: vi.fn(() => ({
      fetch: vi.fn(async () => new Response("application")),
    })),
    setInactivityTimeout: vi.fn(async () => {}),
    destroy: vi.fn(async () => {
      container.running = false;
    }),
  };
  let reconstruction: Promise<unknown> = Promise.resolve();
  const ctx = {
    id: { name: "019b0000-0000-7000-8000-000000000000" },
    container,
    storage,
    exports: {
      DirectoryBackupGateway: vi.fn((options) => options),
    },
    blockConcurrencyWhile: (action: () => Promise<unknown>) => {
      reconstruction = action();
      return reconstruction;
    },
  };
  const authority = {
    inspectSourceRecovery: vi.fn(async () => null),
    admitEffect: vi.fn(async () => true),
    settleEffect: vi.fn(async () => true),
    durableReceiverSettled: vi.fn(async () => true),
  };
  const retirementAllowed = vi.fn(async () => true);
  const env = {
    PROJECT_MAINTENANCE: {
      getByName: () => ({
        retirementAllowed,
        markMutableActivity: vi.fn(async () => {}),
      }),
    },
    SANDBOX_SLEEP_AFTER: "2m",
    PROJECT_COORDINATOR: { getByName: () => authority },
  };
  // Lifecycle tests isolate native policy from lease admission. perform() tests
  // below use the actual receiver; runtime tests supply the real coordinator.
  const create = () => {
    const receiver = new ProjectSandbox(ctx as never, env as never);
    return new Proxy(receiver, {
      get(target, property) {
        const method = Reflect.get(target, property);
        if (property === "destroyCompute")
          return (reason: { purpose: string; correlationId: string }) =>
            reason?.purpose === "lease_recovery"
              ? nativeAdmissions.run(
                  { token: reason.correlationId, pending: new Set() },
                  () => method.call(target, reason),
                )
              : method.call(target, reason);
        if (NATIVE_OPERATIONS.includes(property as never))
          return (...args: unknown[]) =>
            nativeAdmissions.run(
              {
                token:
                  typeof args[0] === "string" ? args[0] : crypto.randomUUID(),
                pending: new Set(),
              },
              () => method.apply(target, args),
            );
        return typeof method === "function" ? method.bind(target) : method;
      },
    });
  };
  return {
    container,
    ctx,
    env,
    data,
    authority,
    retirementAllowed,
    create,
    alarm: () => alarm,
    reconstruction: () => reconstruction,
  };
}

describe("native ProjectSandbox lifecycle", () => {
  it("rechecks active startup after coordinator admission without waking", async () => {
    const f = fixture(true);
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    await f.reconstruction();
    f.authority.admitEffect.mockImplementationOnce(async () => {
      f.container.running = false;
      return true;
    });
    await expect(
      sandbox.perform(crypto.randomUUID(), "startActiveDevelopmentProcess", [
        crypto.randomUUID(),
        {},
        Date.now() + 10_000,
      ]),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(f.authority.settleEffect).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      false,
    );
  });

  it("keeps the active restriction through nested awaits and forbids preparation", async () => {
    const f = fixture(true);
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    await f.reconstruction();
    const active = vi
      .spyOn(WorkspaceManager.prototype, "startActiveDevelopmentProcess")
      .mockImplementationOnce(async (owned) => {
        await Promise.resolve();
        await expect(
          owned.admitSourceContinuity(true, null, Date.now() + 10_000),
        ).rejects.toMatchObject({ code: "workspace.unavailable" });
        f.container.running = false;
        await owned.runCommand({
          argv: ["true"],
          cwd: "/workspace",
          env: {},
          deadlineMs: Date.now() + 10_000,
          maxOutputBytes: 16,
        });
        throw Error("unreachable");
      });
    try {
      await expect(
        sandbox.perform(crypto.randomUUID(), "startActiveDevelopmentProcess", [
          crypto.randomUUID(),
          {},
          Date.now() + 10_000,
        ]),
      ).rejects.toMatchObject({ code: "workspace.unavailable" });
      expect(f.container.start).not.toHaveBeenCalled();
      expect(f.container.exec).not.toHaveBeenCalled();
      expect(f.data.get("source-continuity")).toBeUndefined();
    } finally {
      active.mockRestore();
    }
  });
  it("records cold bookkeeping completion without starting or destroying compute", async () => {
    const f = fixture();
    const id = crypto.randomUUID();
    const admit = vi.fn(async () => true);
    const complete = vi.fn(async () => true);
    Object.assign(f.authority, {
      inspectSourceRecovery: async () => ({
        id,
        status: "pending",
        owner: { nativeEffects: false },
      }),
      admitSourceRecovery: admit,
      completeSourceRecovery: complete,
    });
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    expect(await sandbox.recycleCompute(id)).toBe(true);
    expect(complete).toHaveBeenCalledExactlyOnceWith(id, null);
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(f.container.destroy).not.toHaveBeenCalled();
  });

  it("a failed native barrier retains exact admission and cannot reset compute", async () => {
    const f = fixture(true);
    const id = crypto.randomUUID();
    const complete = vi.fn(async () => true);
    Object.assign(f.authority, {
      inspectSourceRecovery: async () => ({
        id,
        status: "pending",
        owner: { nativeEffects: false },
      }),
      admitSourceRecovery: async () => true,
      completeSourceRecovery: complete,
    });
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    vi.spyOn(sandbox, "inspectGeneration").mockRejectedValue(
      new Error("Physical state unavailable"),
    );
    await expect(sandbox.recycleCompute(id)).rejects.toThrow(
      "Physical state unavailable",
    );
    expect(complete).not.toHaveBeenCalled();
    expect(f.container.destroy).not.toHaveBeenCalled();
  });

  it("refuses attributed lease-recovery destruction even with native admission", async () => {
    const f = fixture(true);
    await expect(
      f.create().destroyCompute({
        purpose: "lease_recovery",
        correlationId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("requires inspection");
    expect(f.container.destroy).not.toHaveBeenCalled();
    expect(f.data.get("last-destruction")).toBeUndefined();
  });
  it("refuses revoked receiver admission before waking compute", async () => {
    const f = fixture();
    f.authority.admitEffect.mockResolvedValue(false);
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    await expect(
      sandbox.perform(crypto.randomUUID(), "ensureCompute", []),
    ).resolves.toEqual({ kind: "ownership_revoked" });
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
  });

  it("refuses missing legacy continuity before waking and does not initialize it", async () => {
    const f = fixture();
    await expect(
      f.create().admitSourceContinuity(false, null, Date.now() + 10_000),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(f.data.get("source-continuity")).toBeUndefined();
  });

  it("persists recovery risk before denial and never clears it by new bootstrap admission", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.admitSourceContinuity(true, null, Date.now() + 10_000);
    f.authority.inspectSourceRecovery.mockResolvedValueOnce({
      continuityRisk: true,
    } as never);
    await expect(
      sandbox.admitSourceContinuity(true, null, Date.now() + 10_000),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    expect(f.data.get("source-continuity")).toMatchObject({ risk: true });
    await expect(
      f.create().admitSourceContinuity(true, null, Date.now() + 10_000),
    ).rejects.toMatchObject({ code: "workspace.source_continuity_unknown" });
    expect(f.container.start).not.toHaveBeenCalled();
  });

  it("retains unknown command effects even when publication is hidden inside a shell", async () => {
    const f = fixture();
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    vi.spyOn(sandbox, "runCommand").mockResolvedValue({
      kind: "result",
      exit_code: 0,
      stdout: "",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "unknown",
    });
    const token = crypto.randomUUID();
    await sandbox.perform(token, "runCommand", [
      { argv: ["sh", "-c", "git push"] },
    ]);
    expect(f.authority.admitEffect).toHaveBeenCalledWith(
      token,
      expect.any(String),
      "durable",
      true,
    );
    expect(f.authority.settleEffect).not.toHaveBeenCalled();
    expect(f.authority.durableReceiverSettled).toHaveBeenCalledWith(
      token,
      expect.any(String),
      true,
    );
  });

  it("settles a completed unsuccessful command without a remote receipt", async () => {
    const f = fixture();
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    vi.spyOn(sandbox, "runCommand").mockResolvedValue({
      kind: "result",
      exit_code: 1,
      stdout: "",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed",
    });
    const token = crypto.randomUUID();
    await sandbox.perform(token, "runCommand", [{ argv: ["false"] }]);
    expect(f.authority.settleEffect).toHaveBeenCalledWith(
      token,
      expect.any(String),
      false,
    );
    expect(f.authority.durableReceiverSettled).not.toHaveBeenCalled();
  });

  it("rejects missing bindings before provider access", async () => {
    expect(() => getProjectSandbox({} as never, crypto.randomUUID())).toThrow(
      "PROJECT_SANDBOX",
    );
    const sandbox = new ProjectSandbox({} as never, {} as never);
    expect(() => sandbox.inspectCompute()).toThrow("container binding");
    await expect(sandbox.ensureCompute()).rejects.toThrow("fence required");
  });

  it("observes cold compute without startup or readiness work", () => {
    const f = fixture();
    expect(f.create().inspectCompute()).toEqual({ status: "cold" });
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(f.container.setInactivityTimeout).not.toHaveBeenCalled();
  });

  it("shares startup and waits for actual exec readiness", async () => {
    const f = fixture();
    let ready!: (code: number) => void;
    f.container.exec.mockResolvedValue({
      exitCode: new Promise((resolve) => {
        ready = resolve;
      }),
    });
    const sandbox = f.create();
    const first = sandbox.ensureCompute();
    const second = sandbox.ensureCompute();
    await vi.waitFor(() => expect(f.container.exec).toHaveBeenCalledOnce());
    expect(sandbox.inspectCompute()).toEqual({ status: "starting" });
    expect(f.container.start).toHaveBeenCalledExactlyOnceWith({
      image: f.container.images.project,
      instance: PROJECT_SANDBOX_POLICY.instance,
      enableInternet: true,
      env: PROJECT_SANDBOX_POLICY.startupEnv,
    });
    ready(0);
    expect(await Promise.all([first, second])).toEqual([
      { status: "available" },
      { status: "available" },
    ]);
    expect(f.container.exec).toHaveBeenCalledWith(
      ["/usr/bin/true"],
      expect.objectContaining({ stdout: "ignore", stderr: "ignore" }),
    );
  });

  it("retries setup around retained running compute without destroy or replaying startup", async () => {
    const f = fixture();
    const failure = new Error("setup response lost");
    f.container.setInactivityTimeout.mockRejectedValueOnce(failure);
    const sandbox = f.create();
    await expect(sandbox.ensureCompute()).rejects.toBe(failure);
    expect(f.container.running).toBe(true);
    expect(f.container.destroy).not.toHaveBeenCalled();
    await expect(sandbox.ensureCompute()).resolves.toEqual({
      status: "available",
    });
    expect(f.container.start).toHaveBeenCalledOnce();
  });

  it("rearms inactivity after DO reconstruction without touching prepared files", async () => {
    const f = fixture();
    await f.create().ensureCompute();
    f.data.set("prepared-source-marker", "retained");
    f.container.start.mockClear();
    f.container.exec.mockClear();
    f.container.setInactivityTimeout.mockClear();
    const reconstructed = f.create();
    await f.reconstruction();
    expect(f.container.setInactivityTimeout).toHaveBeenCalledWith(120_000);
    expect(reconstructed.inspectCompute()).toEqual({ status: "starting" });
    expect(f.container.exec).not.toHaveBeenCalled();
    await reconstructed.ensureCompute();
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.data.get("prepared-source-marker")).toBe("retained");
  });

  it("starts a new physical runtime after deliberate idle shutdown", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.ensureCompute();
    f.container.running = false;
    expect(sandbox.inspectCompute()).toEqual({ status: "cold" });
    await sandbox.ensureCompute();
    expect(f.container.start).toHaveBeenCalledTimes(2);
  });

  it("persists finite work ownership across reconstruction and stops keepalive at expiry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(1_000);
      const f = fixture();
      const token = crypto.randomUUID();
      await f.create().holdWork(token, 201_000);
      expect(f.alarm()).toBe(61_000);
      await expect(f.create().holdWork(token, 202_000)).rejects.toThrow(
        "deadline cannot change",
      );
      const reconstructed = f.create();
      await f.reconstruction();
      await expect(
        reconstructed.holdWork(crypto.randomUUID(), 201_000),
      ).rejects.toThrow("already held");
      expect(await reconstructed.releaseWork(crypto.randomUUID())).toBe(false);
      vi.setSystemTime(61_000);
      await reconstructed.alarm();
      expect(f.alarm()).toBe(121_000);
      const calls = f.container.setInactivityTimeout.mock.calls.length;
      vi.setSystemTime(201_000);
      await reconstructed.alarm();
      expect(f.container.setInactivityTimeout).toHaveBeenCalledTimes(calls);
      expect(f.alarm()).toBeNull();
      expect(f.container.destroy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not wake compute for an interrupted work hold alarm", async () => {
    const f = fixture();
    f.data.set("active-work", {
      token: crypto.randomUUID(),
      deadlineMs: Date.now() + 90_000,
    });
    await f.create().alarm();
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
  });

  it("requires typed destruction attribution and retains intent on unknown outcome", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.ensureCompute();
    await expect(sandbox.destroyCompute("reset" as never)).rejects.toThrow(
      "attribution",
    );
    expect(f.container.destroy).not.toHaveBeenCalled();
    f.container.destroy.mockRejectedValueOnce(new Error("reset response lost"));
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    await expect(sandbox.destroyCompute(reason)).rejects.toThrow(
      "response lost",
    );
    expect(f.container.destroy).toHaveBeenCalledOnce();
    expect(f.data.get("last-destruction")).toMatchObject(reason);
  });

  it.each(["owned_test_reset", "cleanup", "operator_retirement"] as const)(
    "correlates %s destruction with bounded typed telemetry",
    async (purpose) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {});
      try {
        const f = fixture();
        const correlationId = crypto.randomUUID();
        await f.create().destroyCompute({ purpose, correlationId });
        expect(log).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            event: "workspace.compute_destroy",
            purpose,
            operation_id: correlationId,
            outcome: "succeeded",
          }),
        );
        expect(f.data.get("last-destruction")).toMatchObject({
          purpose,
          correlationId,
        });
      } finally {
        log.mockRestore();
      }
    },
  );

  it.each(["success", "unknown"])(
    "retains %s physical outcome when reporting throws",
    async (outcome) => {
      const log = vi.spyOn(console, "log").mockImplementation(() => {
        throw new Error("sink failed");
      });
      try {
        const f = fixture();
        const primary = new Error("destroy response lost");
        if (outcome === "unknown")
          f.container.destroy.mockRejectedValueOnce(primary);
        const sandbox = f.create();
        const reason = {
          purpose: "cleanup" as const,
          correlationId: crypto.randomUUID(),
        };
        if (outcome === "unknown")
          await expect(sandbox.destroyCompute(reason)).rejects.toBe(primary);
        else
          await expect(sandbox.destroyCompute(reason)).resolves.toBeUndefined();
        await expect(sandbox.destroyCompute(reason)).resolves.toBeUndefined();
        expect(sandbox.inspectCompute()).toEqual({ status: "cold" });
      } finally {
        log.mockRestore();
      }
    },
  );

  it("does not issue a readiness exec after reset interrupted configuration", async () => {
    const f = fixture();
    let configured!: () => void;
    f.container.setInactivityTimeout.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          configured = resolve;
        }),
    );
    const sandbox = f.create();
    const interrupted = expect(sandbox.ensureCompute()).rejects.toThrow(
      "interrupted",
    );
    await vi.waitFor(() => expect(configured).toBeTypeOf("function"));
    await sandbox.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
    configured();
    await interrupted;
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(sandbox.inspectCompute()).toEqual({ status: "cold" });
  });

  it("fences readiness when explicit destruction overlaps startup", async () => {
    const f = fixture();
    let ready!: (code: number) => void;
    f.container.exec.mockResolvedValue({
      exitCode: new Promise((resolve) => {
        ready = resolve;
      }),
    });
    const sandbox = f.create();
    const startup = sandbox.ensureCompute();
    // Attach before destruction so the expected rejection is always observed.
    const interrupted = expect(startup).rejects.toThrow("interrupted");
    await vi.waitFor(() => expect(f.container.exec).toHaveBeenCalledOnce());
    await sandbox.destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
    ready(0);
    await interrupted;
    expect(sandbox.inspectCompute()).toEqual({ status: "cold" });
    f.container.exec.mockResolvedValue({ exitCode: Promise.resolve(0) });
    await expect(sandbox.ensureCompute()).resolves.toEqual({
      status: "available",
    });
  });

  it("resolves a fresh same-identity stub after transport failure without replay", async () => {
    const projectId = "019b0000-0000-7000-8000-000000000000";
    const failed = {
      perform: vi.fn(async () => {
        throw new Error("broken transport");
      }),
    };
    const fresh = {
      inspectCompute: vi.fn(async () => ({ status: "starting" })),
    };
    const getByName = vi
      .fn()
      .mockReturnValueOnce(failed)
      .mockReturnValueOnce(fresh);
    const env = { PROJECT_SANDBOX: { getByName } };
    await expect(
      projectOperations.run(
        {
          projectId,
          token: "owned-token",
          signal: new AbortController().signal,
          effect: async (_kind, action) => action(),
        },
        () => getProjectSandbox(env as never, projectId).ensureCompute(),
      ),
    ).rejects.toThrow("transport");
    await expect(
      getProjectSandbox(env as never, projectId).inspectCompute(),
    ).resolves.toEqual({ status: "starting" });
    expect(failed.perform).toHaveBeenCalledExactlyOnceWith(
      "owned-token",
      "ensureCompute",
      [],
    );
    expect(getByName.mock.calls).toEqual([[projectId], [projectId]]);
    expect(() => getProjectSandbox(env as never, "prj_wrong")).toThrow(
      "internal Project ID",
    );
  });
});

it("retains post-backup verification and rejected archive retirement failures without recapture", async () => {
  const f = fixture();
  const sandbox = f.create();
  const record = {
    id: crypto.randomUUID(),
    dir: "/workspace/project",
    size: 10,
    sha256: "a".repeat(64),
    format: "tar+zstd/1",
  };
  const backup = vi.fn(async () => record);
  const remove = vi.fn(async () => {
    throw new Error("rejected archive deletion reply lost");
  });
  Reflect.set(sandbox, "sourceBackupsValue", {
    backup,
    delete: remove,
    intercept: async () => {},
  });
  vi.spyOn(sandbox, "inspectRole").mockResolvedValue(null);
  Reflect.set(sandbox, "localSource", () => ({
    prepare: async () => "b".repeat(40),
    verify: vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("post-backup source verification EIO")),
    verifyBackupPolicy: async () => {},
  }));
  const operation = crypto.randomUUID();
  const error = await sandbox
    .backupSource(operation, Date.now() + 10_000)
    .catch((error) => error);
  const evidence = JSON.stringify(projectPrivateError(error).evidence);
  expect(evidence).toContain("post-backup source verification EIO");
  expect(evidence).toContain("rejected archive deletion reply lost");
  expect(evidence).toContain("source_backup.rejected_retirement");
  expect(await sandbox.inspectSourceBackup(operation)).toEqual({
    status: "retiring",
    record,
  });
  await expect(
    sandbox.backupSource(operation, Date.now() + 10_000),
  ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
  expect(backup).toHaveBeenCalledOnce();
  expect(remove).toHaveBeenCalledOnce();
});

describe("checkpoint-covered idle retirement", () => {
  it("retires once and observes the same identity after replacement without destroying it", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.ensureCompute();
    const intent = crypto.randomUUID();
    expect(await sandbox.retireIdleCompute(intent)).toEqual({
      retirement: "retired",
    });
    await sandbox.ensureCompute();
    expect(await sandbox.retireIdleCompute(intent)).toEqual({
      retirement: "retired",
    });
    expect(f.container.running).toBe(true);
    expect(f.container.destroy).toHaveBeenCalledOnce();
  });
  it.each(["activity", "hold", "socket", "request", "native"])(
    "rejects retirement behind the %s fence",
    async (fence) => {
      const f = fixture();
      const sandbox = f.create();
      await sandbox.ensureCompute();
      if (fence === "activity") f.retirementAllowed.mockResolvedValue(false);
      if (fence === "hold")
        f.data.set("active-work", {
          token: crypto.randomUUID(),
          deadlineMs: Date.now() + 1000,
        });
      if (fence === "socket") Reflect.set(sandbox, "previewSockets", 1);
      if (fence === "request") Reflect.set(sandbox, "previewRequests", 1);
      if (fence === "native") Reflect.set(sandbox, "nativeCalls", 2);
      expect(await sandbox.retireIdleCompute(crypto.randomUUID())).toEqual({
        retirement: "busy",
      });
      expect(f.container.destroy).not.toHaveBeenCalled();
    },
  );
  it("physical activity arriving during the final maintenance await wins admission", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.ensureCompute();
    let release!: (allowed: boolean) => void;
    f.retirementAllowed.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const retiring = sandbox.retireIdleCompute(crypto.randomUUID());
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    Reflect.set(
      sandbox,
      "physicalActivity",
      Reflect.get(sandbox, "physicalActivity") + 1,
    );
    release(true);
    expect(await retiring).toEqual({ retirement: "busy" });
    expect(f.container.destroy).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    "inspects a lost destroy response with physical cold=%s and never repeats it across reconstruction",
    async (cold) => {
      const f = fixture();
      const sandbox = f.create();
      await sandbox.ensureCompute();
      const intent = crypto.randomUUID();
      f.container.destroy.mockImplementationOnce(async () => {
        if (cold) f.container.running = false;
        throw new Error("destroy response lost");
      });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        expect(await sandbox.retireIdleCompute(intent)).toEqual({
          retirement: cold ? "retired" : "unknown",
        });
        expect(log).toHaveBeenCalledOnce();
        expect(JSON.stringify(log.mock.calls)).toContain(
          "destroy response lost",
        );
        expect(JSON.stringify(log.mock.calls)).toContain(
          cold ? "retirement_confirmed" : "unknown",
        );
      } finally {
        log.mockRestore();
      }
      const restored = f.create();
      await f.reconstruction();
      expect(await restored.retireIdleCompute(intent)).toEqual({
        retirement: cold ? "retired" : "unknown",
      });
      expect(f.container.destroy).toHaveBeenCalledOnce();
      if (!cold) {
        expect(
          await restored.perform(crypto.randomUUID(), "ensureCompute", []),
        ).toEqual({ kind: "ownership_revoked" });
        f.container.running = false;
        expect(await restored.inspectIdleRetirement(intent)).toBe("retired");
      }
    },
  );
  it("452-G preserves destroy and inspection failures and keeps the physical fence", async () => {
    const f = fixture();
    const sandbox = f.create();
    await sandbox.ensureCompute();
    const intent = crypto.randomUUID();
    const primary = new Error(
      "owned destroy response lost token=retirement-canary",
    );
    f.container.destroy.mockRejectedValueOnce(primary);
    const inspect = vi
      .spyOn(sandbox, "inspectIdleRetirement")
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("retirement observation EIO"));
    const error = await sandbox
      .retireIdleCompute(intent)
      .catch((error) => error);
    const evidence = JSON.stringify(projectPrivateError(error).evidence);
    expect(evidence).toContain("owned destroy response lost");
    expect(evidence).toContain("retirement observation EIO");
    expect(evidence).toContain("idle_retirement.inspection");
    expect(evidence).not.toContain("retirement-canary");
    expect(await sandbox.idleComputeAvailable()).toBe(false);
    inspect.mockRestore();
    expect(await sandbox.retireIdleCompute(intent)).toEqual({
      retirement: "unknown",
    });
    expect(f.container.destroy).toHaveBeenCalledOnce();
  });

  it("observes fallback cold compute without destruction or fabricated retirement receipt", async () => {
    const f = fixture();
    const sandbox = f.create();
    expect(await sandbox.retireIdleCompute(crypto.randomUUID())).toEqual({
      retirement: "cold",
    });
    expect(f.container.destroy).not.toHaveBeenCalled();
    expect(f.data.has("idle-retirement")).toBe(false);
  });
});

it("an actual preview response stream vetoes retirement before quiescence and through consumption", async () => {
  const f = fixture();
  const sandbox = f.create();
  await sandbox.ensureCompute();
  let producer!: ReadableStreamDefaultController<Uint8Array>;
  f.container.getTcpPort.mockReturnValue({
    fetch: vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              producer = controller;
            },
          }),
        ),
    ),
  });
  const response = await sandbox.fetch(
    new Request("https://preview.example.com/stream"),
  );
  expect(await sandbox.idleComputeAvailable()).toBe(false);
  expect(await sandbox.retireIdleCompute(crypto.randomUUID())).toEqual({
    retirement: "busy",
  });
  producer.enqueue(new TextEncoder().encode("application"));
  producer.close();
  expect(await response.text()).toBe("application");
  expect(await sandbox.idleComputeAvailable()).toBe(true);
  expect(await sandbox.retireIdleCompute(crypto.randomUUID())).toEqual({
    retirement: "retired",
  });
});

it("cold observation during DO restart reconciles an unknown destroy before permitting a replacement", async () => {
  const f = fixture();
  const sandbox = f.create();
  await sandbox.ensureCompute();
  const intent = crypto.randomUUID();
  f.container.destroy.mockRejectedValueOnce(new Error("lost destroy"));
  expect(await sandbox.retireIdleCompute(intent)).toEqual({
    retirement: "unknown",
  });
  expect(await sandbox.idleComputeAvailable()).toBe(false);
  expect(await sandbox.idleComputeAvailable(intent)).toBe(true);
  expect(await sandbox.inspectIdleRetirement(intent)).toBe("unknown");
  f.container.running = false;
  const restored = f.create();
  await f.reconstruction();
  await restored.ensureCompute();
  expect(await restored.inspectIdleRetirement(intent)).toBe("retired");
  expect(f.container.running).toBe(true);
  expect(f.container.destroy).toHaveBeenCalledOnce();
});

it("lost retirement receipt persistence cannot request a blind lease-recovery destroy", async () => {
  const f = fixture();
  const sandbox = f.create();
  await sandbox.ensureCompute();
  const put = f.ctx.storage.put;
  f.ctx.storage.put = async (key, value) => {
    if (
      key === "idle-retirement" &&
      Reflect.get(value as object, "status") === "retired"
    )
      throw new Error("receipt storage unavailable");
    return put(key, value);
  };
  const intent = crypto.randomUUID();
  const token = crypto.randomUUID();
  const error = await sandbox
    .perform(token, "retireIdleCompute", [intent])
    .catch((error) => error);
  const evidence = projectPrivateError(error).evidence;
  expect(
    evidence.nodes.filter(
      (node) => node.message === "receipt storage unavailable",
    ),
  ).toHaveLength(2);
  expect(JSON.stringify(evidence)).toContain("idle_retirement.inspection");
  expect(f.container.destroy).toHaveBeenCalledOnce();
  expect(f.authority.settleEffect).toHaveBeenLastCalledWith(
    token,
    expect.any(String),
    false,
  );
  f.ctx.storage.put = put;
  expect(await sandbox.inspectIdleRetirement(intent)).toBe("retired");
  expect(f.container.destroy).toHaveBeenCalledOnce();
});

it("physical fallback clears a pre-destroy receipt-storage fence before replacement work", async () => {
  const f = fixture();
  const sandbox = f.create();
  await sandbox.ensureCompute();
  const put = f.ctx.storage.put;
  f.ctx.storage.put = async (key, value) => {
    if (key === "idle-retirement") throw new Error("receipt write unavailable");
    return put(key, value);
  };
  expect(await sandbox.retireIdleCompute(crypto.randomUUID())).toEqual({
    retirement: "unknown",
  });
  expect(f.container.destroy).not.toHaveBeenCalled();
  expect(await sandbox.idleComputeAvailable()).toBe(false);
  f.ctx.storage.put = put;
  f.container.running = false;
  await sandbox.perform(crypto.randomUUID(), "ensureCompute", []);
  expect(f.container.running).toBe(true);
  expect(await sandbox.idleComputeAvailable()).toBe(true);
});

it.each([false, true])(
  "preview observation never starts compute or marks durable activity (running=%s)",
  async (running) => {
    const f = fixture(running);
    const markMutableActivity = vi.fn(async () => {});
    f.env.PROJECT_MAINTENANCE.getByName = () => ({
      retirementAllowed: f.retirementAllowed,
      markMutableActivity,
    });
    const sandbox = f.create();
    await f.reconstruction();
    const response = await sandbox.fetchPreviewObservation(
      new Request("http://localhost:5173/", { method: "HEAD" }),
    );
    expect(response.status).toBe(running ? 200 : 503);
    await response.body?.cancel();
    expect(f.container.start).not.toHaveBeenCalled();
    expect(f.container.exec).not.toHaveBeenCalled();
    expect(markMutableActivity).not.toHaveBeenCalled();
    expect(f.container.getTcpPort).toHaveBeenCalledTimes(running ? 1 : 0);
  },
);

it.each(["transport", "stale"])(
  "451-G retains %s keepalive cleanup failure and preserves a replacement hold",
  async (kind) => {
    const f = fixture(true);
    const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
    await f.reconstruction();
    const original = {
      token: crypto.randomUUID(),
      deadlineMs: Date.now() + 90_000,
    };
    const replacement = { ...original, token: crypto.randomUUID() };
    f.data.set("active-work", original);
    const records: Record<string, unknown>[] = [];
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation((record) => {
        records.push(record);
      });
    try {
      if (kind === "transport")
        f.authority.admitEffect.mockImplementationOnce(async () => {
          f.data.set("active-work", replacement);
          throw new Error("keepalive admission socket EIO token=hold-canary");
        });
      else
        f.authority.admitEffect.mockImplementationOnce(async () => {
          f.data.set("active-work", replacement);
          return false;
        });
      const transaction = f.ctx.storage.transaction;
      f.ctx.storage.transaction = async () => {
        throw new Error("stale hold cleanup storage EIO");
      };
      let error: unknown;
      try {
        await sandbox.alarm();
      } catch (caught) {
        error = caught;
      }
      f.ctx.storage.transaction = transaction;
      const evidence = JSON.stringify(projectPrivateError(error).evidence);
      expect(evidence).toContain(
        kind === "transport"
          ? "keepalive admission socket EIO"
          : "project_keepalive_ownership_rejected",
      );
      expect(evidence).toContain("stale hold cleanup storage EIO");
      expect(evidence).toContain("lease_keepalive_cleanup");
      expect(evidence).not.toContain("hold-canary");
      expect(records).toHaveLength(kind === "transport" ? 2 : 1);
      if (kind === "transport")
        expect(records[1]?.origin_error_id).toBe(records[0]?.error_id);
      expect(f.data.get("active-work")).toEqual(replacement);
      expect(f.container.destroy).not.toHaveBeenCalled();
      expect(f.container.start).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  },
);

it("clears only an expected stale keepalive hold without a defect occurrence", async () => {
  const f = fixture(true);
  const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
  await f.reconstruction();
  f.data.set("active-work", {
    token: crypto.randomUUID(),
    deadlineMs: Date.now() + 90_000,
  });
  f.authority.admitEffect.mockResolvedValue(false);
  const log = vi.spyOn(console, "error");
  try {
    await sandbox.alarm();
    expect(f.data.has("active-work")).toBe(false);
    expect(log).not.toHaveBeenCalled();
    expect(f.container.destroy).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});

it("retains recovery receiver source evidence before the coordinator RPC boundary", async () => {
  const f = fixture(true);
  const sandbox = new ProjectSandbox(f.ctx as never, f.env as never);
  await f.reconstruction();
  f.authority.inspectSourceRecovery.mockRejectedValue(
    new Error("native recovery storage pipe EIO token=native-recovery-canary"),
  );
  const records: Record<string, unknown>[] = [];
  const log = vi.spyOn(console, "error").mockImplementation((record) => {
    records.push(record);
  });
  try {
    await expect(
      sandbox.recycleCompute(crypto.randomUUID()),
    ).rejects.toMatchObject({
      nativeOrigin: { status: "emitted", error_id: expect.any(String) },
    });
    expect(records).toHaveLength(1);
    expect(JSON.stringify(records[0])).toContain(
      "native recovery storage pipe EIO",
    );
    expect(JSON.stringify(records[0])).toContain("project-sandbox.test.ts");
    expect(JSON.stringify(records[0])).not.toContain("native-recovery-canary");
    expect(f.container.destroy).not.toHaveBeenCalled();
    expect(f.container.start).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
