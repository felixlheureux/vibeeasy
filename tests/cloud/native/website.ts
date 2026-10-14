import { readFile, writeFile } from "node:fs/promises";
import { expect as browserExpect, expect, type Page } from "@playwright/test";

async function edit(path: string, oldText: string, newText: string) {
  const source = await readFile(path, "utf8");
  expect(source.split(oldText)).toHaveLength(2);
  await writeFile(path, source.replace(oldText, newText));
}
export async function verifyLocal(page: Page, runId: string) {
  let hmrConnected = false;
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) hmrConnected = false;
  });
  page.on("console", (message) => {
    if (message.text() === "[vite] connected.") hmrConnected = true;
  });
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  await browserExpect(
    page.getByRole("heading", { name: "Room for good ideas." }),
  ).toBeVisible();
  const working = new URL(page.url()).origin;
  expect(await (await page.request.get(`${working}/health`)).json()).toEqual({
    status: "ok",
  });
  await browserExpect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex, nofollow",
  );
  expect(
    await page
      .locator(
        'link[rel="canonical"], meta[property="og:url"], meta[property="og:image"]',
      )
      .count(),
  ).toBe(0);
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "About", exact: true })
    .click();
  await browserExpect(page.getByRole("heading", { level: 1 })).toHaveText(
    "A thoughtfulstarting point.",
  );
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Contact", exact: true })
    .click();
  await browserExpect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Good things startwith hello.",
  );
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Home", exact: true })
    .click();
  await browserExpect.poll(() => hmrConnected).toBe(true);
  const heading = `Website saved ${runId}`;
  await edit("src/pages/index.astro", "good ideas.", heading);
  await browserExpect(page.getByRole("heading", { level: 1 })).toContainText(
    heading,
    { timeout: 60_000 },
  );
  // Astro content HMR reloads the document. Wait for the new pinned Vite
  // client connection before editing CSS, so the update cannot be missed.
  await browserExpect.poll(() => hmrConnected).toBe(true);
  const style = "src/styles/global.css";
  await edit(style, ".intro {", ".intro { outline: 3px solid rgb(20, 40, 60);");
  await browserExpect(page.locator(".intro")).toHaveCSS(
    "outline-color",
    "rgb(20, 40, 60)",
  );
  expect(errors).toEqual([]);
}
