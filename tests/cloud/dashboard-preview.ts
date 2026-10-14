import {
  type APIRequestContext,
  type APIResponse,
  type Page,
  request,
} from "@playwright/test";
import { DEFAULT_RUNTIME_CONFIG, getEnvironmentConfig } from "@vibeeasy/config";
import { z } from "zod";

// Test-only wire expectation for the old cloud fixture. Task 512 deletes this
// fixture and migrates its mixed assertions before coherent rollout in 513.
const previewNavigationFixture = z.object({ preview_url: z.string() });

import type { CloudIdentity } from "./oauth.js";

/** Ordinary dashboard login and Cookie-only BFF navigation. Credentials never
 * enter MCP or the generated application browser. No failed request is replayed.
 */
export class DashboardPreview {
  private context: APIRequestContext | undefined;
  private email: string | undefined;
  private authenticated = false;

  constructor(
    private readonly dashboard = getEnvironmentConfig(
      "development",
    ).dashboardUrl,
  ) {}

  async navigate(
    page: Page,
    identity: CloudIdentity,
    projectId: string,
    options: Parameters<Page["goto"]>[1],
  ) {
    const capability = await this.url(identity, projectId);
    try {
      return await page.goto(capability, options);
    } catch {
      throw new Error(
        "PRODUCT: human preview navigation failed; credential details suppressed",
      );
    }
  }

  async url(identity: CloudIdentity, projectId: string): Promise<string> {
    const dashboard = this.dashboard;
    if (this.email && this.email !== identity.email)
      throw new Error("FIXTURE: dashboard identity changed without cleanup");
    this.context ??= await request.newContext({
      baseURL: dashboard,
      timeout: DEFAULT_RUNTIME_CONFIG.operations.defaultOperationTimeoutMs,
      extraHTTPHeaders: { Origin: dashboard, "Sec-Fetch-Site": "same-origin" },
    });
    // Record before login: even a lost response may have created a session.
    if (!this.email) {
      this.email = identity.email;
      const signedIn = await this.operation("/api/sign-in", 204, {
        email: identity.email,
        password: identity.password,
      });
      await signedIn.dispose();
      this.authenticated = true;
    }
    if (!this.authenticated)
      throw new Error(
        "PRODUCT: dashboard login unresolved; inspect before retry",
      );
    const result = await this.operation(
      `/api/projects/${projectId}/workspace/preview-url`,
      200,
    );
    try {
      const parsed = previewNavigationFixture.safeParse(
        await result.json().catch(() => null),
      );
      if (!parsed.success)
        throw new Error(
          "PRODUCT: dashboard preview capability contract invalid",
        );
      return parsed.data.preview_url;
    } finally {
      await result.dispose();
    }
  }

  private async operation(path: string, status: number, data?: object) {
    if (!this.context) throw new Error("FIXTURE: dashboard context is absent");
    let result: APIResponse;
    try {
      result = await this.context.post(path, {
        ...(data ? { data } : {}),
        maxRedirects: 0,
      });
    } catch {
      throw new Error(
        "PRODUCT: dashboard request outcome unknown; inspect before retry",
      );
    }
    if (result.status() !== status) {
      const actualStatus = result.status();
      await result.dispose();
      throw new Error(
        `PRODUCT: dashboard request rejected (HTTP ${actualStatus}); details suppressed`,
      );
    }
    if (result.headers()["cache-control"] !== "no-store") {
      await result.dispose();
      throw new Error(
        "PRODUCT: dashboard credential response must be no-store",
      );
    }
    return result;
  }

  async close(): Promise<void> {
    if (!this.context) return;
    try {
      if (this.email)
        await (await this.operation("/api/sign-out", 204, {})).dispose();
    } finally {
      await this.context.dispose();
      this.context = undefined;
      this.email = undefined;
      this.authenticated = false;
    }
  }
}
