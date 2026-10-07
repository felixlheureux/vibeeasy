import { resolveRuntimeConfig } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { getDiagnosticContext } from "../errors.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

const source = {
  template: {
    versionId: "fixture-version",
    sourceRef: "fixture-source",
    bootstrapAllowed: true,
  },
  databaseEnabled: true,
  branch: "vibeeasy/dev",
};

describe("native workspace reconciliation", () => {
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
        await expect(runtime.ensure("project", source)).resolves.toMatchObject({
          status: "ready",
        });
      else {
        const error = await runtime
          .ensure("project", source)
          .catch((value) => value);
        expect(error).toMatchObject({
          code: "workspace.outcome_unknown",
          cause,
        });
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
      await expect(runtime.ensure("project", source)).rejects.toMatchObject({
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
      await expect(runtime.ensure("project", source)).rejects.toMatchObject({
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
