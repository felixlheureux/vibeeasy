import {
  type Browser,
  type BrowserContext,
  chromium,
  type Page,
} from "@playwright/test";

export class AcceptanceBrowser {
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
