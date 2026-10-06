import { expect, type Page } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import { buildPreviewHost } from "@vibeeasy/contracts";
import { previewEmbeddingResponse } from "../../apps/platform/src/sandbox/preview-embedding.js";

/** Browser security proof with owned HTTP fixtures; cloud acceptance owns actual bootstrap/HMR. */
export async function reviewWorkingAppEmbedding(page: Page, projectId: string) {
  const dashboard = getEnvironmentConfig("local").dashboardUrl;
  const prefix = getEnvironmentConfig("local").previewHostPrefix;
  if (prefix !== "prj-" && prefix !== "project-")
    throw new Error("Invalid preview prefix");
  const host = buildPreviewHost(
    projectId,
    getEnvironmentConfig("local").previewDomain,
    prefix,
  );
  const capability = `https://${host}/s/local-security-fixture`;
  const status = `${dashboard}/api/projects/${projectId}/workspace`;
  const issuance = `${status}/preview-url`;
  let requests = 0;
  const html = previewEmbeddingResponse(
    new Response(
      `<!doctype html><html><body><h1 id="working">Private fixture</h1><form action="/submitted"><button>Submit form</button></form></body></html>`,
      {
        headers: {
          "Content-Type": "text/html",
          "Content-Security-Policy": "script-src 'self'; frame-ancestors *",
          "X-Frame-Options": "DENY",
        },
      },
    ),
    dashboard,
  );
  const headers = Object.fromEntries(html.headers);
  const body = await html.text();
  await page.route(status, (route) =>
    route.fulfill({ json: { workspace: { status: "ready" } } }),
  );
  await page.route(issuance, (route) => {
    requests++;
    return route.fulfill({ json: { preview_url: capability } });
  });
  const context = page.context();
  await context.route(`https://${host}/**`, (route) =>
    route.fulfill({ headers, body }),
  );
  try {
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Open working app", exact: true }),
    ).toBeEnabled();
    await page
      .getByRole("button", { name: "Open working app", exact: true })
      .click();
    const frame = page.frameLocator('iframe[title="Working app"]');
    await expect(frame.locator("#working")).toHaveText("Private fixture");
    expect(requests).toBe(1);
    expect(await page.locator("body").innerText()).not.toContain(
      "local-security-fixture",
    );
    expect(
      await frame.locator("body").evaluate(() => {
        try {
          void window.parent.document;
          return false;
        } catch {
          return true;
        }
      }),
    ).toBe(true);
    expect(
      await frame.locator("body").evaluate(() => {
        try {
          if (!window.top) throw new Error("Missing top");
          window.top.location.href = "https://attacker.invalid/";
          return false;
        } catch {
          return true;
        }
      }),
    ).toBe(true);
    await frame.getByRole("button", { name: "Submit form" }).click();
    await expect
      .poll(() =>
        page
          .frames()
          .some((value) => new URL(value.url()).pathname === "/submitted"),
      )
      .toBe(true);
    const attacker = await context.newPage();
    try {
      await attacker.route("https://attacker.invalid/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<iframe src="https://${host}/"></iframe>`,
        }),
      );
      const violation = attacker.waitForEvent("console", {
        predicate: (message) => message.text().includes("frame-ancestors"),
        timeout: 5_000,
      });
      await attacker.goto("https://attacker.invalid/");
      await violation;
      await expect(
        attacker.frameLocator("iframe").locator("#working"),
      ).toHaveCount(0);
    } finally {
      await attacker.close();
    }
    await page.getByRole("button", { name: "Close working app" }).click();
    await expect(page.locator('iframe[title="Working app"]')).toHaveCount(0);
  } finally {
    await page.unroute(status);
    await page.unroute(issuance);
    await context.unroute(`https://${host}/**`);
    await page.reload();
  }
}
