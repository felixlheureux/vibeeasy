import {
  DEFAULT_QUOTA_POLICY,
  DEFAULT_RUNTIME_CONFIG,
  resolveQuotaPolicy,
  resolveRuntimeConfig,
} from "@vibeeasy/config";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import { CloudflareBrowserRuntime } from "./cloudflare-runtime.js";

const mock = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock("@cloudflare/playwright", () => ({ connect: mock.connect }));

const origin = "https://prj-test.sandbox.vibeeasy.dev";

function setup(
  runtimeConfig = DEFAULT_RUNTIME_CONFIG.browser,
  observationPolicy = DEFAULT_QUOTA_POLICY.observation,
  telemetry?: Telemetry,
) {
  let currentUrl = `${origin}/home`;
  let routeHandler: ((route: unknown) => Promise<void>) | undefined;
  let pageHandler: ((page: unknown) => void) | undefined;
  let count = 1;
  let effect: (() => Promise<void>) | undefined;
  const close = vi.fn(async () => {});
  const locator = {
    count: vi.fn(async () => count),
    click: vi.fn(async () => {
      await effect?.();
    }),
    fill: vi.fn(async () => {
      await effect?.();
    }),
    press: vi.fn(async () => {
      await effect?.();
    }),
  };
  const page = {
    url: () => currentUrl,
    setViewportSize: vi.fn(async () => {}),
    screenshot: vi.fn(async () => Buffer.from([1, 2, 3])),
    goto: vi.fn(async (url: string) => {
      currentUrl = url;
      return { status: (): number => 200 };
    }),
    getByRole: vi.fn(() => locator),
    getByLabel: vi.fn(() => locator),
    getByText: vi.fn(() => locator),
    getByTestId: vi.fn(() => locator),
  };
  const context = {
    pages: () => [page],
    route: vi.fn(async (_pattern: string, handler: typeof routeHandler) => {
      routeHandler = handler;
    }),
    unroute: vi.fn(async () => {}),
    on: vi.fn((_event: string, handler: typeof pageHandler) => {
      pageHandler = handler;
    }),
    off: vi.fn(async () => {}),
  };
  const contexts = [context];
  mock.connect.mockResolvedValue({ contexts: () => contexts, close });
  const browser = {
    acquire: vi.fn(async () => ({ sessionId: "session" })),
    getSession: vi.fn(async () => ({ sessionId: "session" })),
    closeSession: vi.fn(async () => {}),
  };
  const runtime = new CloudflareBrowserRuntime(
    browser as never,
    runtimeConfig,
    observationPolicy,
    telemetry,
  );
  return {
    runtime,
    browser,
    page,
    contexts,
    locator,
    setCount: (value: number) => {
      count = value;
    },
    setEffect: (value: () => Promise<void>) => {
      effect = value;
    },
    request: async (url: string) => {
      const abort = vi.fn(async () => {});
      await routeHandler?.({
        request: () => ({ url: () => url }),
        abort,
        continue: vi.fn(async () => {}),
      });
      return abort;
    },
    popup: () => {
      const popupClose = vi.fn(async () => {});
      pageHandler?.({ close: popupClose });
      return popupClose;
    },
  };
}

beforeEach(() => mock.connect.mockReset());

describe("guarded browser interaction", () => {
  it.each(["connect", "context", "navigate", "response"] as const)(
    "classifies %s failure without claiming HTTP preview unavailability",
    async (phase) => {
      const warn = vi.fn();
      const fixture = setup(
        DEFAULT_RUNTIME_CONFIG.browser,
        DEFAULT_QUOTA_POLICY.observation,
        { warn } as unknown as Telemetry,
      );
      if (phase === "connect")
        mock.connect.mockRejectedValueOnce(new Error("private-session-token"));
      if (phase === "context") fixture.contexts.pop();
      if (phase === "navigate")
        fixture.page.goto.mockRejectedValueOnce(
          new Error("private-session-token"),
        );
      if (phase === "response")
        fixture.page.goto.mockResolvedValueOnce(null as never);
      const error = await fixture.runtime
        .openPreview("session", `${origin}/s/private-session-token`, origin)
        .catch((e: unknown) => e);
      expect(error).toMatchObject({
        code: "browser.unavailable",
        definition: { retry: "inspect_first" },
      });
      expect(warn).toHaveBeenCalledWith("browser.open_phase_failed", {
        phase,
        failure_kind: expect.stringMatching(/^browser_[a-z_]+$/),
      });
      expect(JSON.stringify(warn.mock.calls)).not.toContain(
        "private-session-token",
      );
      expect((error as VibeEasyError).cause).not.toMatchObject({
        message: expect.stringContaining("private-session-token"),
      });
    },
  );
  it("preserves preview unavailability for an observed HTTP rejection", async () => {
    const fixture = setup();
    fixture.page.goto.mockImplementationOnce(async () => ({
      status: () => 503,
    }));
    await expect(
      fixture.runtime.openPreview("session", `${origin}/s/bootstrap`, origin),
    ).rejects.toMatchObject({
      code: "preview.unavailable",
      definition: { retry: "backoff" },
    });
  });
  it("classifies uncertain liveness and close as browser failures without assuming expiry", async () => {
    const fixture = setup();
    fixture.browser.getSession.mockRejectedValueOnce(
      new Error("private-provider-id"),
    );
    await expect(fixture.runtime.alive("session")).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    fixture.browser.closeSession.mockRejectedValueOnce(
      new Error("private-provider-id"),
    );
    await expect(fixture.runtime.close("session")).rejects.toMatchObject({
      code: "browser.unavailable",
    });
    fixture.browser.getSession.mockRejectedValueOnce({ status: 410 });
    await expect(fixture.runtime.alive("session")).resolves.toBe(false);
  });
  it("keeps a safe Browser Run failure category through a semantic wrapper", async () => {
    const fixture = setup();
    const providerError = new TypeError(
      "sensitive page content Bearer secret-token",
    );
    providerError.stack =
      "TypeError: sensitive page content Bearer secret-token\n    at acquire (/srv/browser.js:42:7)\nprivate rendered body";
    fixture.browser.acquire.mockRejectedValueOnce(providerError);
    const error = await fixture.runtime
      .acquire("allowed.example")
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "browser.unavailable" });
    const safeCause = (error as VibeEasyError).cause as Error;
    expect(safeCause).toMatchObject({
      name: "TypeError",
      message: "browser_acquire_type_error",
      stack: expect.stringContaining("/srv/browser.js:42:7"),
    });
    expect(safeCause.stack).not.toContain("sensitive page content");
    expect(safeCause.stack).not.toContain("secret-token");
    expect(safeCause.stack).not.toContain("rendered body");
  });
  it("opens preview in the existing context before detaching", async () => {
    const fixture = setup();
    await fixture.runtime.openPreview(
      "session",
      `${origin}/s/bootstrap`,
      origin,
    );
    expect(fixture.page.goto).toHaveBeenCalledWith(
      `${origin}/s/bootstrap`,
      expect.objectContaining({ waitUntil: "domcontentloaded" }),
    );
  });
  it("reconnects to the persistent context and rejects a missing context", async () => {
    const fixture = setup();
    await fixture.runtime.openPreview(
      "session",
      `${origin}/s/bootstrap`,
      origin,
    );
    expect(mock.connect).toHaveBeenCalledWith(fixture.browser, {
      sessionId: "session",
      persistent: true,
    });
    fixture.contexts.pop();
    await expect(
      fixture.runtime.openPreview("session", `${origin}/s/bootstrap`, origin),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
    expect(fixture.page.goto).toHaveBeenCalledOnce();
  });
  it("reports only a safe phase and failure category when preview navigation fails", async () => {
    const warn = vi.fn();
    const fixture = setup(
      DEFAULT_RUNTIME_CONFIG.browser,
      DEFAULT_QUOTA_POLICY.observation,
      { warn } as unknown as Telemetry,
    );
    fixture.page.goto.mockRejectedValueOnce(
      new Error("private preview URL and rendered customer data"),
    );
    await expect(
      fixture.runtime.openPreview("session", `${origin}/s/secret`, origin),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
    expect(warn).toHaveBeenCalledWith("browser.open_phase_failed", {
      phase: "navigate",
      failure_kind: "browser_open_provider_error",
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(
      "private preview URL",
    );
  });
  it("uses typed idle, action, and screenshot overrides while keeping the guardrail fixed", async () => {
    const runtimeConfig = resolveRuntimeConfig({
      browser: {
        sessionIdleTimeoutMs: 90_000,
        actionTimeoutMs: 5_000,
        screenshotTimeoutMs: 7_000,
      },
    }).browser;
    const observationPolicy = resolveQuotaPolicy({
      observation: { maxBrowserScreenshotBytes: 2 },
    }).observation;
    const fixture = setup(runtimeConfig, observationPolicy);
    await fixture.runtime.acquire("allowed.example");
    expect(fixture.browser.acquire).toHaveBeenCalledWith({
      keepAlive: 90_000,
      recording: false,
      guardrails: { allowedDomains: ["allowed.example"] },
    });
    await fixture.runtime.interact("session", origin, {
      kind: "click",
      target: { by: "text", value: "Save" },
    });
    expect(fixture.locator.click).toHaveBeenCalledWith({ timeout: 5_000 });
    await expect(
      fixture.runtime.screenshot("session", origin, {
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
    expect(fixture.page.screenshot).toHaveBeenCalledWith(
      expect.objectContaining({ timeout: 7_000 }),
    );
  });
  it("captures the existing target within the viewport and detaches without closing the session", async () => {
    const fixture = setup();
    expect(
      await fixture.runtime.screenshot("session", origin, {
        width: 640,
        height: 480,
      }),
    ).toEqual(Buffer.from([1, 2, 3]));
    expect(fixture.page.setViewportSize).toHaveBeenCalledWith({
      width: 640,
      height: 480,
    });
    expect(fixture.page.screenshot).toHaveBeenCalledWith({
      type: "jpeg",
      quality: 65,
      fullPage: false,
      scale: "css",
      timeout: DEFAULT_RUNTIME_CONFIG.browser.screenshotTimeoutMs,
    });
    expect(fixture.browser.closeSession).not.toHaveBeenCalled();
    fixture.page.screenshot.mockResolvedValueOnce(
      Buffer.alloc(
        DEFAULT_QUOTA_POLICY.observation.maxBrowserScreenshotBytes + 1,
      ),
    );
    await expect(
      fixture.runtime.screenshot("session", origin, {
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({ code: "browser.unavailable" });
    expect(fixture.browser.closeSession).not.toHaveBeenCalled();
    fixture.page.screenshot.mockRejectedValueOnce(
      new Error("sensitive page text"),
    );
    await expect(
      fixture.runtime.screenshot("session", origin, {
        width: 640,
        height: 480,
      }),
    ).rejects.toMatchObject({
      code: "browser.unavailable",
      message: expect.not.stringContaining("sensitive page text"),
    });
    expect(fixture.browser.closeSession).not.toHaveBeenCalled();
  });
  it("clicks a unique semantic target and supports fill, press, and same-origin path navigation", async () => {
    const fixture = setup();
    const target = { by: "role" as const, role: "button", name: "Save" };
    await expect(
      fixture.runtime.interact("session", origin, { kind: "click", target }),
    ).resolves.toEqual({ status: "applied" });
    await fixture.runtime.interact("session", origin, {
      kind: "fill",
      target: { by: "label", value: "Name" },
      value: "private-value",
    });
    await fixture.runtime.interact("session", origin, {
      kind: "press",
      target: { by: "test_id", value: "submit" },
      key: "Enter",
    });
    await fixture.runtime.interact("session", origin, {
      kind: "navigate",
      path: "/settings",
    });
    expect(fixture.page.goto).toHaveBeenCalledWith(
      `${origin}/settings`,
      expect.anything(),
    );
    expect(fixture.locator.fill).toHaveBeenCalledWith(
      "private-value",
      expect.anything(),
    );
  });

  it("rejects absent and ambiguous targets before dispatching input", async () => {
    const fixture = setup();
    const action = {
      kind: "click" as const,
      target: { by: "text" as const, value: "Save" },
    };
    fixture.setCount(0);
    await expect(
      fixture.runtime.interact("session", origin, action),
    ).rejects.toMatchObject({ code: "browser.target_not_found" });
    fixture.setCount(2);
    await expect(
      fixture.runtime.interact("session", origin, action),
    ).rejects.toMatchObject({ code: "browser.target_ambiguous" });
    expect(fixture.locator.click).not.toHaveBeenCalled();
  });

  it("blocks direct off-origin navigation and indirect requests/popups", async () => {
    const fixture = setup();
    await expect(
      fixture.runtime.interact("session", origin, {
        kind: "navigate",
        path: "//evil.example/",
      }),
    ).rejects.toMatchObject({ code: "request.validation_failed" });
    fixture.setEffect(async () => {
      expect(
        await fixture.request("https://evil.example/secret"),
      ).toHaveBeenCalled();
    });
    await expect(
      fixture.runtime.interact("session", origin, {
        kind: "click",
        target: { by: "text", value: "External" },
      }),
    ).rejects.toMatchObject({ code: "browser.navigation_blocked" });
    expect(fixture.browser.closeSession).toHaveBeenCalledWith("session");
    fixture.setEffect(async () => {
      fixture.popup();
    });
    await expect(
      fixture.runtime.interact("session", origin, {
        kind: "click",
        target: { by: "text", value: "Popup" },
      }),
    ).rejects.toMatchObject({ code: "browser.navigation_blocked" });
  });

  it("returns inspect-first unknown outcome without exposing fill input or provider error", async () => {
    const fixture = setup();
    fixture.setEffect(async () => {
      throw new Error("private-value appeared in provider trace");
    });
    await expect(
      fixture.runtime.interact("session", origin, {
        kind: "fill",
        target: { by: "label", value: "Password" },
        value: "private-value",
      }),
    ).rejects.toMatchObject({
      code: "browser.outcome_unknown",
      message: expect.not.stringContaining("private-value"),
    });
  });
});
