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

import { projectOperations } from "../ide/project-operation.js";
import { nativeAdmissions } from "./native-admission.js";
import { NATIVE_OPERATIONS } from "./native-io.js";
import { ProjectSandbox } from "./project-sandbox.js";
import { getProjectSandbox } from "./runtime.js";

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
      GitEgress: vi.fn((options) => options),
      DirectoryBackupGateway: vi.fn((options) => options),
    },
    blockConcurrencyWhile: (action: () => Promise<unknown>) => {
      reconstruction = action();
      return reconstruction;
    },
  };
  const authority = {
    admitEffect: vi.fn(async () => true),
    settleEffect: vi.fn(async () => true),
    publicationReceiverSettled: vi.fn(async () => true),
  };
  const env = {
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
    create,
    alarm: () => alarm,
    reconstruction: () => reconstruction,
  };
}

describe("native ProjectSandbox lifecycle", () => {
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
      undefined,
    );
    expect(f.authority.settleEffect).not.toHaveBeenCalled();
    expect(f.authority.publicationReceiverSettled).toHaveBeenCalledWith(
      token,
      expect.any(String),
      true,
    );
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

  it("pins trusted repository identity and reinstalls props after DO-only restart", async () => {
    const f = fixture();
    const sandbox = f.create();
    const policy = {
      allowedRepository: "vibeeasy/project-one",
      repositoryId: 99,
    };
    await sandbox.configureGitAccess(policy);
    expect(f.container.start).not.toHaveBeenCalled();
    await sandbox.ensureCompute();
    expect(f.ctx.exports.GitEgress).toHaveBeenLastCalledWith({
      props: { policy },
    });
    await expect(
      sandbox.configureGitAccess({ ...policy, repositoryId: 100 }),
    ).rejects.toThrow("cannot change");
    f.create();
    await f.reconstruction();
    expect(f.ctx.exports.GitEgress).toHaveBeenLastCalledWith({
      props: { policy },
    });
    expect(f.container.interceptOutboundHttp).toHaveBeenLastCalledWith(
      "github.com",
      { props: { policy } },
    );
    f.container.interceptOutboundHttp.mockRejectedValueOnce(
      new Error("intercept unavailable"),
    );
    await expect(sandbox.configureGitAccess(policy)).rejects.toThrow(
      "intercept unavailable",
    );
    expect(f.container.destroy).not.toHaveBeenCalled();
    await sandbox.ensureCompute();
    expect(f.ctx.exports.GitEgress).toHaveBeenLastCalledWith({
      props: { policy },
    });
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

  it.each([
    "owned_test_reset",
    "cleanup",
    "lease_recovery",
    "operator_retirement",
  ] as const)(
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
