import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

import { getDiagnosticContext } from "../errors.js";
import { CloudflareWorkspaceRuntime } from "./ide-runtime.js";
import { CloudflareWorkspaceComputeControl } from "./runtime.js";

describe("Cloudflare workspace compute control", () => {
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
