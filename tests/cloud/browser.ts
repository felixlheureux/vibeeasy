import {
  type Browser,
  type BrowserContext,
  chromium,
  expect,
  type Page,
} from "@playwright/test";
import type { CloudMcpClient } from "./mcp.js";

export class PreviewBrowser {
  private browser: Browser | undefined;
  private context: BrowserContext | undefined;

  async getContext(): Promise<BrowserContext> {
    this.browser ??= await chromium.launch();
    this.context ??= await this.browser.newContext();
    return this.context;
  }

  async newPage(): Promise<Page> {
    const context = await this.getContext();
    return context.newPage();
  }

  async open(previewUrl: string, expectedMarker: string): Promise<Page> {
    await this.closeContext();
    this.browser ??= await chromium.launch();
    this.context = await this.browser.newContext();
    const page = await this.context.newPage();
    const failedResponses: { resourceType: string; status: number }[] = [];
    let failedRequests = 0;
    let pageErrors = 0;
    const responseListener = (
      response: import("@playwright/test").Response,
    ) => {
      if (response.status() >= 400 && failedResponses.length < 16)
        failedResponses.push({
          resourceType: response.request().resourceType(),
          status: response.status(),
        });
    };
    const requestListener = () => {
      failedRequests++;
    };
    const errorListener = () => {
      pageErrors++;
    };
    page.on("response", responseListener);
    page.on("requestfailed", requestListener);
    page.on("pageerror", errorListener);
    try {
      const response = await page.goto(previewUrl, {
        waitUntil: "networkidle",
        timeout: 120_000,
      });
      if (response?.status() !== 200) {
        throw new Error(
          `Preview navigation failed: HTTP ${response?.status() ?? "no response"}`,
        );
      }
      await expect
        .poll(() => page.locator("#e2e-marker").textContent(), {
          timeout: 60_000,
        })
        .toBe(expectedMarker);
      return page;
    } catch {
      console.info(
        "CLOUD_PREVIEW_LOAD_FAILURE",
        JSON.stringify({ failedResponses, failedRequests, pageErrors }),
      );
      throw new Error(
        "PRODUCT: human preview load failed; credential details suppressed",
      );
    } finally {
      page.off("response", responseListener);
      page.off("requestfailed", requestListener);
      page.off("pageerror", errorListener);
    }
  }

  async assertHmr(
    page: Page,
    client: CloudMcpClient,
    projectId: string,
    source: string,
    expectedMarker: string,
  ): Promise<void> {
    const browserMarker = await page.evaluate(() => {
      const value = crypto.randomUUID();
      (
        globalThis as typeof globalThis & { __vibeeasyCloudMarker?: string }
      ).__vibeeasyCloudMarker = value;
      return value;
    });
    const originalUrl = page.url();

    await client.callTool("workspace.write", {
      project_id: projectId,
      path: "src/App.tsx",
      content: source,
    });
    await expect
      .poll(() => page.locator("#e2e-marker").textContent(), {
        timeout: 60_000,
      })
      .toBe(expectedMarker);
    expect(page.url()).toBe(originalUrl);
    expect(
      await page.evaluate(
        () =>
          (globalThis as typeof globalThis & { __vibeeasyCloudMarker?: string })
            .__vibeeasyCloudMarker,
      ),
    ).toBe(browserMarker);
  }

  async closeContext(): Promise<void> {
    await this.context?.close();
    this.context = undefined;
  }

  async close(): Promise<void> {
    await this.closeContext();
    await this.browser?.close();
    this.browser = undefined;
  }
}
