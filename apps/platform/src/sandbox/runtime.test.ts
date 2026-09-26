import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

import { getDiagnosticContext } from "../errors.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

describe("Cloudflare workspace compute control", () => {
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
      phase: "workspace_ensure",
      project_id: "prj_cf_1",
    });
  });
});
