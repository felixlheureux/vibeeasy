import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { BrowserRuntime } from "./runtime.js";

/** Browser Run IDs and Playwright objects stay inside this adapter. */
export class CloudflareBrowserRuntime implements BrowserRuntime {
  constructor(private readonly browser: Env["BROWSER"]) {}

  async acquire(allowedHostname: string): Promise<string> {
    try {
      const result = await this.browser.acquire({
        keepAlive: 600_000,
        recording: false,
        guardrails: { allowedDomains: [allowedHostname] },
      });
      return result.sessionId;
    } catch {
      throw new VibeEasyError("preview.unavailable");
    }
  }

  async alive(handle: string): Promise<boolean> {
    try {
      const session = await this.browser.getSession(handle);
      if (!session || session.endTime !== undefined) return false;
      const { connect } = await import("@cloudflare/playwright");
      const connection = await connect(this.browser, handle);
      try {
        return connection.isConnected();
      } finally {
        await connection.close().catch(() => {});
      }
    } catch {
      return false;
    }
  }

  async openPreview(
    handle: string,
    bootstrapUrl: string,
    origin: string,
  ): Promise<void> {
    let connection:
      | Awaited<ReturnType<typeof import("@cloudflare/playwright").connect>>
      | undefined;
    try {
      const { connect } = await import("@cloudflare/playwright");
      connection = await connect(this.browser, handle);
      const page = await connection.newPage();
      const response = await page.goto(bootstrapUrl, {
        waitUntil: "domcontentloaded",
        timeout: 20_000,
      });
      const finalUrl = new URL(page.url());
      if (!response || response.status() >= 400 || finalUrl.origin !== origin) {
        throw new VibeEasyError("preview.unavailable");
      }
    } catch {
      throw new VibeEasyError("preview.unavailable");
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
      throw new VibeEasyError("preview.unavailable");
    }
  }
}
