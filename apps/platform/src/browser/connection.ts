import type { BrowserWorker } from "@cloudflare/playwright";

/**
 * The pinned Cloudflare Playwright connect implementation forwards `persistent`
 * to CDP. Without it, each connection omits the default browser context, so
 * later requests cannot see the Project's page after the first disconnect.
 */
export async function connectProjectBrowser(
  browser: BrowserWorker,
  sessionId: string,
) {
  const { connect } = await import("@cloudflare/playwright");
  const options = { sessionId, persistent: true };
  return connect(browser, options);
}
