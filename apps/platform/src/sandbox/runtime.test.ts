import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

import { getDiagnosticContext } from "../errors.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

describe("Cloudflare workspace compute control", () => {
  const source = {
    repository_full_name: "owner/repo",
    repository_id: 1,
    branch: "vibeeasy/dev",
  };

  it("classifies exhausted cold admission as unavailable", async () => {
    const unavailable = Object.assign(new Error("cold"), {
      name: "ContainerUnavailableError",
      context: {
        reason: "container_starting",
        retryable: true,
        retryAfterMs: 0,
      },
    });
    const workspace = {
      inspect: vi.fn(),
      ensure: vi.fn(async () => {
        throw unavailable;
      }),
      checkpoint: vi.fn(),
      prepare: vi.fn(),
    };
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      (() => ({})) as never,
      workspace as never,
    );
    let caught: unknown;
    try {
      await runtime.ensure("project", source);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: "workspace.unavailable" });
    expect(getDiagnosticContext(caught)).toMatchObject({
      phase: "workspace_ensure.container_admission",
      attempt: 4,
      provider_failure_kind: "not_started",
      sandbox_reason: "container_starting",
      retry_after_ms: 0,
    });
    expect(workspace.ensure).toHaveBeenCalledTimes(4);
    expect(workspace.inspect).not.toHaveBeenCalled();
  });

  it.each(["OperationInterruptedError", "RPCTransportError"])(
    "inspects after %s without repeating preparation",
    async (name) => {
      const workspace = {
        inspect: vi.fn(async () => ({
          status: "ready",
          branch: source.branch,
        })),
        ensure: vi.fn(async () => {
          throw Object.assign(new Error("lost"), { name });
        }),
        checkpoint: vi.fn(),
        prepare: vi.fn(),
      };
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({})) as never,
        workspace as never,
      );
      await expect(runtime.ensure("project", source)).resolves.toMatchObject({
        status: "ready",
      });
      expect(workspace.ensure).toHaveBeenCalledOnce();
      expect(workspace.inspect).toHaveBeenCalledOnce();
    },
  );

  it("returns inspect-first when uncertain work is not observed ready", async () => {
    const workspace = {
      inspect: vi.fn(async () => ({ status: "cold" })),
      ensure: vi.fn(async () => {
        throw Object.assign(new Error("lost"), { name: "RPCTransportError" });
      }),
      checkpoint: vi.fn(),
      prepare: vi.fn(),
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
    expect(workspace.inspect).toHaveBeenCalledOnce();
  });

  it("uses remaining policy deadline after preparation for remote exec and local wait", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10_000);
      const output = vi.fn(async () => ({
        exitCode: 0,
        stdout: new Uint8Array(),
        stderr: new Uint8Array(),
        timedOut: false,
        truncated: false,
      }));
      const exec = vi.fn(async () => ({ output }));
      const workspace = {
        inspect: vi.fn(),
        ensure: vi.fn(),
        checkpoint: vi.fn(),
        prepare: vi.fn(async () => {
          vi.setSystemTime(15_000);
        }),
      };
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({ exec })) as never,
        workspace as never,
      );
      await runtime.exec(
        "project",
        {
          repository_full_name: "owner/repo",
          repository_id: 1,
          branch: "vibeeasy/dev",
        },
        ["test"],
        {
          deadlineMs: 20_000,
          commandTimeoutMs: 6_000,
          maxOutputBytes: 10,
          headroomMs: 1_000,
        },
      );
      expect(exec).toHaveBeenCalledWith(
        ["test"],
        expect.objectContaining({ timeout: 4_000 }),
      );
      expect(output).toHaveBeenCalledWith({ maxBytes: 10, timeout: 5_000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("denies command launch after preparation consumes the deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10_000);
      const exec = vi.fn();
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({ exec })) as never,
        {
          inspect: vi.fn(),
          ensure: vi.fn(),
          checkpoint: vi.fn(),
          prepare: vi.fn(async () => {
            vi.setSystemTime(19_500);
          }),
        } as never,
      );
      await expect(
        runtime.exec(
          "project",
          {
            repository_full_name: "owner/repo",
            repository_id: 1,
            branch: "vibeeasy/dev",
          },
          ["mutate"],
          {
            deadlineMs: 20_000,
            commandTimeoutMs: 6_000,
            maxOutputBytes: 10,
            headroomMs: 1_000,
          },
        ),
      ).rejects.toMatchObject({ code: "execution.outcome_unknown" });
      expect(exec).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not reset the deadline after a preparation retry", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(10_000);
      const output = vi.fn(async () => ({
        exitCode: 0,
        stdout: new Uint8Array(),
        stderr: new Uint8Array(),
        timedOut: false,
        truncated: false,
      }));
      const exec = vi.fn(async () => ({ output }));
      let attempts = 0;
      const prepare = vi.fn(async () => {
        attempts++;
        vi.setSystemTime(attempts === 1 ? 13_000 : 17_000);
        if (attempts === 1)
          throw Object.assign(new Error("cold"), {
            name: "ContainerUnavailableError",
          });
      });
      const runtime = new CloudflareWorkspaceRuntime(
        {} as never,
        (() => ({ exec })) as never,
        {
          inspect: vi.fn(),
          ensure: vi.fn(),
          checkpoint: vi.fn(),
          prepare,
        } as never,
      );
      await runtime.exec(
        "project",
        {
          repository_full_name: "owner/repo",
          repository_id: 1,
          branch: "vibeeasy/dev",
        },
        ["test"],
        {
          deadlineMs: 20_000,
          commandTimeoutMs: 6_000,
          maxOutputBytes: 10,
          headroomMs: 1_000,
        },
      );
      expect(prepare).toHaveBeenCalledTimes(2);
      expect(exec).toHaveBeenCalledWith(
        ["test"],
        expect.objectContaining({ timeout: 2_000 }),
      );
      expect(output).toHaveBeenCalledWith({ maxBytes: 10, timeout: 3_000 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("destroys the project Sandbox exactly once", async () => {
    const destroy = vi.fn(async () => {});
    const sandboxForProject = vi.fn(() => ({ destroy }));
    const control = new CloudflareWorkspaceComputeControl(
      {} as never,
      sandboxForProject as never,
    );
    await control.destroy("018f0000-0000-7000-8000-000000000000");
    expect(sandboxForProject).toHaveBeenCalledOnce();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it("enriches Cloudflare Sandbox failures with diagnostic context without logging", async () => {
    const sandboxForProject = vi.fn(() => ({}));
    const mockWorkspace = {
      inspect: vi.fn(),
      ensure: vi.fn(async () => {
        throw new Error("Sandbox RPC timeout");
      }),
      checkpoint: vi.fn(),
      prepare: vi.fn(),
    };
    const runtime = new CloudflareWorkspaceRuntime(
      {} as never,
      sandboxForProject as never,
      mockWorkspace as never,
    );
    let caught: unknown;
    try {
      await runtime.ensure("prj_cf_1", {
        repository_full_name: "vibeeasy/project-1",
        repository_id: 1,
        branch: "vibeeasy/dev",
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeDefined();
    const diagnostic = getDiagnosticContext(caught);
    expect(diagnostic).toMatchObject({
      provider: "cloudflare",
      provider_operation: "sandbox.ensure",
      phase: "workspace_ensure.container_admission",
      project_id: "prj_cf_1",
      attempt: 1,
    });
  });
});
