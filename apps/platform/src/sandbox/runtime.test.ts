import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

import { CloudflareWorkspaceComputeControl } from "./runtime.js";

describe("Cloudflare workspace compute control", () => {
  it("destroys the app Sandbox exactly once", async () => {
    const destroy = vi.fn(async () => {});
    const sandboxForApp = vi.fn(() => ({ destroy }));
    const control = new CloudflareWorkspaceComputeControl(
      {} as never,
      sandboxForApp as never,
    );
    await control.destroy("018f0000-0000-7000-8000-000000000000");
    expect(sandboxForApp).toHaveBeenCalledOnce();
    expect(destroy).toHaveBeenCalledOnce();
  });
});
