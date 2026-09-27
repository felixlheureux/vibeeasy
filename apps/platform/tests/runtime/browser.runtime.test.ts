import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import { describe, expect, it, vi } from "vitest";
import { CloudflareBrowserRuntime } from "../../src/browser/cloudflare-runtime.js";
import type { Env } from "../../src/env.js";

describe("Browser Run adapter", () => {
  const createRuntime = (binding: Env["BROWSER"]) =>
    new CloudflareBrowserRuntime(
      binding,
      DEFAULT_RUNTIME_CONFIG.browser,
      DEFAULT_QUOTA_POLICY.observation,
    );
  it("acquires with an exact preview-host guardrail and no recording", async () => {
    const binding = {
      acquire: vi.fn(async () => ({ sessionId: "private-provider-id" })),
    } as unknown as Env["BROWSER"];
    const runtime = createRuntime(binding);
    expect(await runtime.acquire("project-abc.sandbox.vibeeasy.dev")).toBe(
      "private-provider-id",
    );
    expect(binding.acquire).toHaveBeenCalledWith({
      keepAlive: DEFAULT_RUNTIME_CONFIG.browser.sessionIdleTimeoutMs,
      recording: false,
      guardrails: { allowedDomains: ["project-abc.sandbox.vibeeasy.dev"] },
    });
  });

  it("treats an already expired provider session as closed", async () => {
    const binding = {
      getSession: vi.fn(async () => null),
      closeSession: vi.fn(),
    } as unknown as Env["BROWSER"];
    await createRuntime(binding).close("expired-id");
    expect(binding.closeSession).not.toHaveBeenCalled();
  });

  it("accepts provider expiry between inspection and close", async () => {
    const binding = {
      getSession: vi.fn(async () => ({ sessionId: "expired-id" })),
      closeSession: vi.fn(async () => {
        throw { status: 404 };
      }),
    } as unknown as Env["BROWSER"];
    await expect(
      createRuntime(binding).close("expired-id"),
    ).resolves.toBeUndefined();
  });
});
