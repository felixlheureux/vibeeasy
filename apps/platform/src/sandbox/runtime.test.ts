import { resolveRuntimeConfig } from "@vibeeasy/config";
import {
  buildPreviewHost,
  formatProjectId,
  parseProjectId,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext, projectPrivateError } from "../errors.js";
import { deriveGeneratedAppAuthSecret } from "../projects/generated-app-auth-secret.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

const source = {
  template: {
    versionId: "fixture-version",
    sourceRef: "fixture-source",
    bootstrapAllowed: true,
  },
  databaseEnabled: true,
  accountsEnabled: false,
  branch: "vibeeasy/dev",
};

describe("native workspace reconciliation", () => {
  it.each(["failed", "unconfirmed", "confirmed"])(
    "retains coverage failure through read-only reconciliation: %s",
    async (outcome) => {
      const primary = new Error("coverage reply lost");
      const cover = vi.fn().mockRejectedValue(primary);
      const inspect = vi.fn(async () => {
        if (outcome === "failed")
          throw new Error("coverage receipt unavailable");
        return outcome === "confirmed";
      });
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({
          coverCheckpointContinuity: cover,
          inspectCheckpointCoverage: inspect,
        })) as never,
      );
      const logs = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const result = runtime.coverCheckpointContinuity(
          "project",
          { generation: "generation", activity: 1 },
          {
            checkpointId: "checkpoint",
            backupId: "backup",
            commitSha: "a".repeat(40),
            archiveSha256: "b".repeat(64),
          },
        );
        if (outcome === "confirmed") {
          await expect(result).resolves.toBe(true);
          expect(JSON.stringify(logs.mock.calls)).toContain(
            "coverage reply lost",
          );
          expect(JSON.stringify(logs.mock.calls)).toContain(
            "coverage_confirmed",
          );
        } else {
          const error = await result.catch((error) => error);
          const evidence = JSON.stringify(projectPrivateError(error).evidence);
          expect(evidence).toContain("coverage reply lost");
          if (outcome === "failed") {
            expect(evidence).toContain("coverage receipt unavailable");
            expect(evidence).toContain("checkpoint.coverage_inspection");
          } else expect(error).toBe(primary);
        }
        expect(cover).toHaveBeenCalledOnce();
        expect(inspect).toHaveBeenCalledOnce();
      } finally {
        logs.mockRestore();
      }
    },
  );

  it("narrows active startup to one generation-bound RPC without ordinary ensure/replay", async () => {
    const generation = crypto.randomUUID();
    const start = vi.fn(async () => ({ status: "ready" }));
    const ensure = vi.fn();
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      (() => ({
        inspectGeneration: async () => generation,
        startActiveDevelopmentProcess: start,
      })) as never,
      { ensure } as never,
    );
    await runtime.startActiveDevelopmentProcess("project", source);
    expect(start).toHaveBeenCalledExactlyOnceWith(
      generation,
      source,
      expect.any(Number),
      undefined,
    );
    expect(ensure).not.toHaveBeenCalled();
    start.mockRejectedValueOnce(new Error("launch response lost"));
    await expect(
      runtime.startActiveDevelopmentProcess("project", source),
    ).rejects.toMatchObject({ code: "workspace.outcome_unknown" });
    expect(start).toHaveBeenCalledTimes(2);
    expect(ensure).not.toHaveBeenCalled();
  });

  it("rejects cold active-start before auth or any mutation", async () => {
    const start = vi.fn();
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      (() => ({
        inspectGeneration: async () => null,
        startActiveDevelopmentProcess: start,
      })) as never,
    );
    await expect(
      runtime.startActiveDevelopmentProcess("project", {
        ...source,
        accountsEnabled: true,
      }),
    ).rejects.toMatchObject({
      code: "workspace.unavailable",
      cause: { message: "active_workspace_required" },
    });
    expect(start).not.toHaveBeenCalled();
  });

  it("normalizes unavailable generation observation before native start", async () => {
    const start = vi.fn();
    const cause = new Error("native observation unavailable");
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      (() => ({
        inspectGeneration: async () => {
          throw cause;
        },
        startActiveDevelopmentProcess: start,
      })) as never,
    );
    await expect(
      runtime.startActiveDevelopmentProcess("project", source),
    ).rejects.toMatchObject({ code: "workspace.unavailable", cause });
    expect(start).not.toHaveBeenCalled();
  });
  it.each(["ready", "cold", "failed"])(
    "uses fresh B after A loses readiness response: %s",
    async (state) => {
      const a = {},
        b = {};
      const resolve = vi.fn().mockReturnValueOnce(a).mockReturnValue(b);
      const cause = new Error("lost native RPC");
      const workspace = {
        ensure: vi.fn(async (_stub, _source, options) => {
          options.onPhase("dev_server_readiness");
          throw cause;
        }),
        inspectReady: vi.fn(async (stub) => {
          expect(stub).toBe(b);
          if (state === "failed") throw new Error("B unavailable");
          return { status: state, branch: source.branch };
        }),
      };
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        resolve as never,
        workspace as never,
      );
      if (state === "ready")
        await expect(
          runtime.ensure("project", source, true),
        ).resolves.toMatchObject({
          status: "ready",
        });
      else {
        const error = await runtime
          .ensure("project", source, true)
          .catch((value) => value);
        expect(error).toMatchObject({
          code: "workspace.outcome_unknown",
          cause: state === "failed" ? expect.any(AggregateError) : cause,
        });
        if (state === "failed") {
          const evidence = JSON.stringify(projectPrivateError(error).evidence);
          expect(evidence).toContain("lost native RPC");
          expect(evidence).toContain("B unavailable");
          expect(evidence).toContain("workspace_ensure.readiness_inspection");
        }
        expect(getDiagnosticContext(error)).toMatchObject({
          provider_failure_kind: "outcome_unknown",
          reconciliation_status:
            state === "failed" ? "unavailable" : "not_ready",
        });
      }
      expect(workspace.ensure).toHaveBeenCalledExactlyOnceWith(
        a,
        source,
        expect.anything(),
      );
      expect(workspace.inspectReady).toHaveBeenCalledOnce();
    },
  );

  it.each(["development_db_restore", "git_hydration"])(
    "never certifies readiness after uncertain %s",
    async (phase) => {
      const workspace = {
        ensure: vi.fn(async (_stub, _source, options) => {
          options.onPhase(phase);
          throw new Error("lost");
        }),
        inspectReady: vi.fn(),
      };
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({})) as never,
        workspace as never,
      );
      await expect(
        runtime.ensure("project", source, true),
      ).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      expect(workspace.ensure).toHaveBeenCalledOnce();
      expect(workspace.inspectReady).not.toHaveBeenCalled();
    },
  );

  it("does not inspect after the original budget expires", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10000);
      const config = resolveRuntimeConfig({
        operations: { defaultOperationTimeoutMs: 120000 },
      });
      const workspace = {
        ensure: vi.fn(async (_stub, _source, options) => {
          options.onPhase("dev_server_readiness");
          vi.setSystemTime(options.deadline.deadlineMs);
          throw new Error("lost");
        }),
        inspectReady: vi.fn(),
      };
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({})) as never,
        workspace as never,
        config,
      );
      await expect(
        runtime.ensure("project", source, true),
      ).rejects.toMatchObject({
        code: "workspace.outcome_unknown",
      });
      expect(workspace.inspectReady).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([15000, 19500])(
    "uses the original exec budget after preparation reaches %s",
    async (now) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(10000);
        const runCommand = vi.fn(async () => ({
          kind: "result",
          exit_code: 0,
          stdout: "",
          stderr: "",
          timed_out: false,
          truncated: false,
          execution_outcome: "completed",
        }));
        const prepare = vi.fn(async () => {
          vi.setSystemTime(now);
        });
        const runtime = new CloudflareWorkspaceRuntime(
          {} as never,
          (() => ({ runCommand })) as never,
          { prepare } as never,
        );
        const result = runtime.exec("project", source, ["test"], {
          deadlineMs: 20000,
          commandTimeoutMs: 6000,
          maxOutputBytes: 10,
          headroomMs: 1000,
        });
        if (now === 19500) {
          await expect(result).rejects.toMatchObject({
            code: "execution.outcome_unknown",
          });
          expect(runCommand).not.toHaveBeenCalled();
        } else {
          await result;
          expect(runCommand).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
              argv: ["test"],
              deadlineMs: 19000,
              maxOutputBytes: 10,
            }),
          );
        }
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("destroys exactly the selected Project with typed attribution", async () => {
    const destroyCompute = vi.fn(async () => {});
    const getByName = vi.fn(() => ({ destroyCompute }));
    const control = new CloudflareWorkspaceComputeControl({
      PROJECT_SANDBOX: { getByName },
    } as never);
    const id = "018f0000-0000-7000-8000-000000000000";
    const reason = {
      purpose: "owned_test_reset" as const,
      correlationId: crypto.randomUUID(),
    };
    await control.destroy(id, reason);
    expect(getByName).toHaveBeenCalledExactlyOnceWith(id);
    expect(destroyCompute).toHaveBeenCalledExactlyOnceWith(reason);
  });
});

describe("Working App auth composition", () => {
  const id = "01995b6f-0000-7000-8000-000000000004";
  const root = "0123456789abcdef0123456789abcdef";
  const env = {
    VIBEEASY_APP_AUTH_ROOT_SECRET: root,
    PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
    PREVIEW_HOST_PREFIX: "prj-",
  };
  it("derives exact Project/Working inputs, preserves checkpoint resumption and changes opaque identity with root/origin", async () => {
    const ensure = vi.fn(async () => ({ status: "ready" }));
    const resumeAfterCheckpoint = vi.fn();
    const workspace = { ensure, resumeAfterCheckpoint };
    const runtime = new CloudflareWorkspaceRuntime(
      env as never,
      (() => ({})) as never,
      workspace as never,
    );
    const enabled = { ...source, accountsEnabled: true };
    await runtime.ensure(id, enabled, true);
    const auth = (
      ensure.mock.calls[0] as unknown as [
        unknown,
        unknown,
        { auth: { secret: string; origin: string; identity: string } },
      ]
    )[2].auth;
    expect(auth.secret).toBe(
      await deriveGeneratedAppAuthSecret(
        root,
        parseProjectId(formatProjectId(id)),
        "working",
      ),
    );
    expect(auth.origin).toBe(
      `https://${buildPreviewHost(formatProjectId(id), env.PREVIEW_BASE_HOST, "prj-")}`,
    );
    expect(auth.identity).toMatch(/^[a-f0-9]{64}$/);
    expect(auth.identity).not.toContain(auth.secret);
    await runtime.resumeAfterCheckpoint(id, true, undefined, enabled);
    expect(resumeAfterCheckpoint).toHaveBeenCalledWith(
      expect.anything(),
      true,
      undefined,
      auth,
    );
    for (const change of [
      { VIBEEASY_APP_AUTH_ROOT_SECRET: `${root}new` },
      { PREVIEW_BASE_HOST: "preview.other.test" },
    ]) {
      const other = new CloudflareWorkspaceRuntime(
        { ...env, ...change } as never,
        (() => ({})) as never,
        workspace as never,
      );
      await other.ensure(id, enabled, true);
      const latest = (
        ensure.mock.lastCall as unknown as [
          unknown,
          unknown,
          { auth: { identity: string } },
        ]
      )[2].auth;
      expect(latest.identity).not.toBe(auth.identity);
    }
  });
  it("requires configured root before touching Sandbox and omits auth for disabled Projects", async () => {
    const resolve = vi.fn(() => ({}));
    const ensure = vi.fn(async () => ({ status: "ready" }));
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      resolve as never,
      { ensure } as never,
    );
    await expect(
      runtime.ensure(id, { ...source, accountsEnabled: true }, true),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    await expect(
      runtime.resumeAfterCheckpoint(id, true, undefined, {
        ...source,
        accountsEnabled: true,
      }),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    expect(resolve).not.toHaveBeenCalled();
    await runtime.ensure(id, source);
    expect(ensure).toHaveBeenCalledWith(
      expect.anything(),
      source,
      expect.objectContaining({ auth: undefined }),
    );
  });
  it("ordinary ensure needs no app auth configuration and never reconciles app startup", async () => {
    const ensure = vi.fn(async () => ({
      status: "ready",
      dev_process_id: null,
    }));
    const inspectReady = vi.fn();
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      (() => ({})) as never,
      { ensure, inspectReady } as never,
    );
    await runtime.ensure(id, { ...source, accountsEnabled: true });
    expect(ensure).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        startDevelopmentProcess: false,
        auth: undefined,
      }),
    );
    expect(inspectReady).not.toHaveBeenCalled();
  });

  it("does not derive/inject auth into arbitrary workspace.exec", async () => {
    const runCommand = vi.fn(async () => ({
      kind: "result",
      exit_code: 0,
      stdout: "",
      stderr: "",
      timed_out: false,
      truncated: false,
      execution_outcome: "completed",
    }));
    const runtime = new CloudflareWorkspaceRuntime(
      env as never,
      (() => ({ runCommand })) as never,
      { prepare: vi.fn() } as never,
    );
    await runtime.exec(id, { ...source, accountsEnabled: true }, ["env"]);
    const input = (
      runCommand.mock.calls[0] as unknown as [{ env: Record<string, string> }]
    )[0];
    expect(input.env).not.toHaveProperty("BETTER_AUTH_SECRET");
    expect(input.env).not.toHaveProperty("VIBEEASY_APP_ORIGIN");
  });
});
