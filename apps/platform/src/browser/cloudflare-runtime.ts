import type { Page, Route } from "@cloudflare/playwright";
import type { QuotaPolicy, RuntimeConfig } from "@vibeeasy/config";
import type { BrowserAction, BrowserInteractResult } from "@vibeeasy/contracts";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import { connectProjectBrowser } from "./connection.js";
import type { BrowserPreviewState, BrowserRuntime } from "./runtime.js";

/** Browser messages can contain page/input text. Keep type and stack frames only. */
function browserFailureCause(error: unknown, operation: string): Error {
  if (
    error instanceof VibeEasyError &&
    error.cause instanceof Error &&
    /^browser_[a-z_]+$/.test(error.cause.message)
  ) {
    return error.cause;
  }
  const type =
    error instanceof TypeError
      ? "type_error"
      : error instanceof Error && error.name === "TimeoutError"
        ? "timeout"
        : "provider_error";
  const safe = new Error(`browser_${operation}_${type}`);
  if (error instanceof Error) {
    if (/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/.test(error.name))
      safe.name = error.name;
    // Playwright may include page text and selector values before its frames.
    // Frame-only retention gives operators a call site without those payloads.
    const frames = error.stack
      ?.split("\n")
      .filter((line) =>
        /^\s+at [A-Za-z0-9_.$<> /():-]{1,500}:\d+:\d+\)?$/.test(line),
      )
      .slice(0, 20);
    if (frames?.length)
      safe.stack = `${safe.name}: ${safe.message}\n${frames.join("\n")}`;
  }
  return safe;
}

/** Browser Run IDs and Playwright objects stay inside this adapter. */
export class CloudflareBrowserRuntime implements BrowserRuntime {
  constructor(
    private readonly browser: Env["BROWSER"],
    private readonly runtimeConfig: RuntimeConfig["browser"],
    private readonly observationPolicy: QuotaPolicy["observation"],
    private readonly verifyPreviewAccess: (
      token: string,
      projectPublicId: string,
    ) => Promise<boolean>,
    private readonly telemetry?: Telemetry,
  ) {}

  async acquire(allowedHostname: string): Promise<string> {
    try {
      const result = await this.browser.acquire({
        keepAlive: this.runtimeConfig.sessionIdleTimeoutMs,
        recording: false,
        guardrails: { allowedDomains: [allowedHostname] },
      });
      return result.sessionId;
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        error.status === 429
      ) {
        const headers = "headers" in error ? error.headers : undefined;
        const raw =
          headers instanceof Headers ? headers.get("Retry-After") : null;
        const seconds = raw === null ? NaN : Number(raw);
        const retryAfterMs =
          Number.isFinite(seconds) && seconds >= 0
            ? Math.min(Math.round(seconds * 1000), 300_000)
            : undefined;
        throw new VibeEasyError("provider.rate_limited", {
          cause: browserFailureCause(error, "acquire"),
          ...(retryAfterMs === undefined
            ? {}
            : {
                diagnostic: { retry_after_ms: retryAfterMs },
                details: { retry_after_ms: retryAfterMs },
              }),
        });
      }
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "acquire"),
      });
    }
  }

  async alive(handle: string): Promise<boolean> {
    try {
      const session = await this.browser.getSession(handle);
      if (!session || session.endTime !== undefined) return false;
      const connection = await connectProjectBrowser(this.browser, handle);
      try {
        if (!connection.isConnected())
          throw new Error("browser_connection_unavailable");
        return true;
      } finally {
        await connection.close().catch(() => {});
      }
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        (error.status === 404 || error.status === 410)
      )
        return false;
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "liveness"),
      });
    }
  }

  async validatePreview(
    handle: string,
    origin: string,
    projectPublicId: string,
  ): Promise<BrowserPreviewState> {
    let connection:
      | Awaited<ReturnType<typeof connectProjectBrowser>>
      | undefined;
    try {
      const session = await this.browser
        .getSession(handle)
        .catch((error: unknown) => {
          if (
            typeof error === "object" &&
            error !== null &&
            "status" in error &&
            (error.status === 404 || error.status === 410)
          )
            return null;
          throw error;
        });
      if (!session || session.endTime !== undefined) return "session_gone";
      connection = await connectProjectBrowser(this.browser, handle);
      if (!connection.isConnected())
        throw new Error("browser_connection_unavailable");
      const contexts = connection.contexts();
      const context = contexts[0];
      if (contexts.length !== 1 || !context)
        throw new Error("browser_context_invalid");
      const pages = context.pages();
      if (pages.length > 1)
        throw new VibeEasyError("browser.navigation_blocked");
      const page = pages[0];
      if (!page || page.isClosed()) return "page_missing";
      const url = page.url();
      if (url === "about:blank") return "page_missing";
      if (new URL(url).origin !== origin)
        throw new VibeEasyError("browser.navigation_blocked");
      // A literal probe has no application action and uses the existing action
      // clock. Only the pinned provider crash signal permits page replacement.
      try {
        const probe = await page.waitForFunction("true", null, {
          timeout: this.runtimeConfig.actionTimeoutMs,
        });
        await probe.dispose();
      } catch (error) {
        if (
          error instanceof Error &&
          /^page\.waitForFunction: Target crashed(?:\s|$)/.test(error.message)
        )
          return "page_crashed";
        throw error;
      }
      const cookies = await context.cookies(url);
      const secure = cookies.filter(
        (cookie) => cookie.name === "__Host-ve_preview",
      );
      const selected = secure.length
        ? secure
        : cookies.filter((cookie) => cookie.name === "ve_preview");
      if (selected.length > 1)
        throw new Error("browser_preview_cookie_ambiguous");
      const token = selected[0]?.value;
      if (!token || !(await this.verifyPreviewAccess(token, projectPublicId)))
        return "access_invalid";
      // Reject a concurrent target change rather than attest another document.
      if (page.isClosed() || page.url() !== url || context.pages().length !== 1)
        throw new Error("browser_page_changed");
      return "ready";
    } catch (error) {
      if (
        error instanceof VibeEasyError &&
        error.code === "browser.navigation_blocked"
      )
        throw error;
      // Only the authoritative session lookup establishes expiry; a later
      // connect/observation 404 may instead mean an uncertain target failure.
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "validation"),
      });
    } finally {
      await connection?.close().catch(() => {});
    }
  }

  async openPreview(
    handle: string,
    bootstrapUrl: string,
    origin: string,
    replaceCrashedPage = false,
    beforeNavigate?: () => Promise<void>,
  ): Promise<void> {
    let phase: "connect" | "context" | "page" | "navigate" | "response" =
      "connect";
    let connection:
      | Awaited<ReturnType<typeof import("@cloudflare/playwright").connect>>
      | undefined;
    try {
      connection = await connectProjectBrowser(this.browser, handle);
      phase = "context";
      // The persistent CDP connection exposes the default context across
      // requests. A context created with browser.newPage() is temporary.
      const contexts = connection.contexts();
      if (contexts.length !== 1)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_context_invalid"),
        });
      phase = "page";
      const context = contexts[0];
      if (!context)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_context_invalid"),
        });
      if (context.pages().length > 1)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_context_invalid"),
        });
      const retained = context.pages()[0];
      if (replaceCrashedPage && retained && !retained.isClosed())
        await retained.close();
      const page =
        (replaceCrashedPage || retained?.isClosed() ? undefined : retained) ??
        (await context.newPage());
      // A single lease-owned transitional target may be blank, but never foreign.
      if (page.url() !== "about:blank" && new URL(page.url()).origin !== origin)
        throw new VibeEasyError("browser.navigation_blocked");
      if (new URL(bootstrapUrl).origin !== origin)
        throw new VibeEasyError("browser.navigation_blocked");
      await beforeNavigate?.();
      // Recheck target ownership after the cross-connection observer handoff.
      if (
        context.pages().length !== 1 ||
        context.pages()[0] !== page ||
        page.isClosed() ||
        (page.url() !== "about:blank" && new URL(page.url()).origin !== origin)
      )
        throw new Error("browser_page_changed");
      phase = "navigate";
      const response = await page.goto(bootstrapUrl, {
        waitUntil: "domcontentloaded",
        timeout: this.runtimeConfig.pageLoadTimeoutMs,
      });
      phase = "response";
      const finalUrl = new URL(page.url());
      if (!response)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_preview_response_missing"),
        });
      if (response.status() >= 400 || finalUrl.origin !== origin) {
        throw new VibeEasyError("preview.unavailable", {
          cause: new Error("browser_preview_response_invalid"),
        });
      }
    } catch (error) {
      const cause = browserFailureCause(error, "open");
      this.telemetry?.warn("browser.open_phase_failed", {
        phase,
        failure_kind: cause.message,
      });
      if (
        error instanceof VibeEasyError &&
        error.code === "browser.navigation_blocked"
      )
        throw error;
      throw new VibeEasyError(
        error instanceof VibeEasyError && error.code === "preview.unavailable"
          ? error.code
          : "browser.unavailable",
        { cause },
      );
    } finally {
      // A connection made with connect() detaches on close; closeSession() destroys it.
      await connection?.close().catch(() => {});
    }
  }

  async close(handle: string): Promise<void> {
    try {
      if (await this.browser.getSession(handle)) {
        await this.browser.closeSession(handle);
      }
    } catch (error) {
      // The session can expire after getSession and before closeSession.
      if (
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        (error.status === 404 || error.status === 410)
      )
        return;
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "close"),
      });
    }
  }

  async interact(
    handle: string,
    origin: string,
    action: BrowserAction,
  ): Promise<BrowserInteractResult> {
    let connection: Awaited<ReturnType<typeof connectProjectBrowser>>;
    try {
      connection = await connectProjectBrowser(this.browser, handle);
    } catch (error) {
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "connect"),
      });
    }
    const context = connection.contexts()[0];
    const page = context?.pages()[0];
    let blocked = false;
    let actionStarted = false;
    const allowed = (raw: string) => {
      try {
        return new URL(raw).origin === origin;
      } catch {
        return false;
      }
    };
    const onPage = (newPage: Page) => {
      blocked = true;
      void newPage.close().catch(() => {});
    };
    const routeHandler = async (route: Route) => {
      if (!allowed(route.request().url())) {
        blocked = true;
        await route.abort().catch(() => {});
      } else {
        await route.continue();
      }
    };
    try {
      if (!context || !page)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_page_missing"),
        });
      if (context.pages().length !== 1 || !allowed(page.url())) {
        await this.close(handle).catch(() => {});
        throw new VibeEasyError("browser.navigation_blocked");
      }
      // Browser Run's fixed hostname guardrail also blocks cross-host subresources.
      // The route blocks cross-origin requests before navigation; the page listener
      // contains new targets. Both are scoped to this interaction connection.
      await context.route("**/*", routeHandler);
      context.on("page", onPage);
      if (action.kind === "navigate") {
        if (
          !action.path.startsWith("/") ||
          action.path.startsWith("//") ||
          action.path.includes("\\")
        )
          throw new VibeEasyError("request.validation_failed");
        const destination = new URL(action.path, origin);
        if (destination.origin !== origin)
          throw new VibeEasyError("browser.navigation_blocked");
        actionStarted = true;
        await page.goto(destination.href, {
          waitUntil: "domcontentloaded",
          timeout: this.runtimeConfig.actionTimeoutMs,
        });
      } else {
        const target = action.target;
        const locator =
          target.by === "role"
            ? page.getByRole(target.role as Parameters<Page["getByRole"]>[0], {
                name: target.name,
                exact: true,
              })
            : target.by === "label"
              ? page.getByLabel(target.value, { exact: true })
              : target.by === "text"
                ? page.getByText(target.value, { exact: true })
                : page.getByTestId(target.value);
        const count = await locator.count();
        if (count === 0) throw new VibeEasyError("browser.target_not_found");
        if (count > 1) throw new VibeEasyError("browser.target_ambiguous");
        actionStarted = true;
        if (action.kind === "click")
          await locator.click({ timeout: this.runtimeConfig.actionTimeoutMs });
        if (action.kind === "fill")
          await locator.fill(action.value, {
            timeout: this.runtimeConfig.actionTimeoutMs,
          });
        if (action.kind === "press")
          await locator.press(action.key === "Space" ? " " : action.key, {
            timeout: this.runtimeConfig.actionTimeoutMs,
          });
      }
      if (blocked || !allowed(page.url()) || context.pages().length !== 1)
        throw new VibeEasyError("browser.navigation_blocked");
      return { status: "applied" };
    } catch (error) {
      if (blocked || (page && !allowed(page.url()))) {
        await this.close(handle).catch(() => {});
        throw new VibeEasyError("browser.navigation_blocked");
      }
      if (error instanceof VibeEasyError) throw error;
      // Playwright may have dispatched an input before timeout/detach. Its raw
      // error can contain the fill value or page text, so never retain it.
      throw new VibeEasyError(
        actionStarted ? "browser.outcome_unknown" : "browser.unavailable",
        {
          cause: browserFailureCause(
            error,
            actionStarted ? "interact" : "prepare",
          ),
        },
      );
    } finally {
      if (context) {
        context.off("page", onPage);
        await context.unroute("**/*", routeHandler).catch(() => {});
      }
      await connection.close().catch(() => {});
    }
  }

  async screenshot(
    handle: string,
    origin: string,
    size: { width: number; height: number },
  ): Promise<Uint8Array> {
    let connection:
      | Awaited<ReturnType<typeof import("@cloudflare/playwright").connect>>
      | undefined;
    try {
      connection = await connectProjectBrowser(this.browser, handle);
      const context = connection.contexts()[0];
      const page = context?.pages()[0];
      if (
        !page ||
        context.pages().length !== 1 ||
        new URL(page.url()).origin !== origin
      )
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_screenshot_page_invalid"),
        });
      await page.setViewportSize(size);
      const bytes = await page.screenshot({
        type: "jpeg",
        quality: 65,
        fullPage: false,
        scale: "css",
        timeout: this.runtimeConfig.screenshotTimeoutMs,
      });
      if (bytes.byteLength > this.observationPolicy.maxBrowserScreenshotBytes)
        throw new VibeEasyError("browser.unavailable", {
          cause: new Error("browser_screenshot_too_large"),
        });
      return bytes;
    } catch (error) {
      // Capture errors may contain page text or URLs. The logical session remains intact.
      throw new VibeEasyError("browser.unavailable", {
        cause: browserFailureCause(error, "screenshot"),
      });
    } finally {
      await connection?.close().catch(() => {});
    }
  }
}
