import { readFile, writeFile } from "node:fs/promises";
import { expect as browserExpect, expect, type Page } from "@playwright/test";

async function edit(path: string, oldText: string, newText: string) {
  const source = await readFile(path, "utf8");
  expect(source.split(oldText)).toHaveLength(2);
  await writeFile(path, source.replace(oldText, newText));
}
export async function verifyLocal(page: Page, runId: string) {
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  await browserExpect(
    page.getByRole("heading", {
      name: "Temperature studio",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Temperature", { exact: true }).fill("100");
  await browserExpect(
    page.getByRole("status", { name: "Converted temperature" }),
  ).toHaveText("212 °F");
  const working = new URL(page.url()).origin;
  expect(await (await page.request.get(`${working}/health`)).json()).toEqual({
    status: "ok",
  });
  expect(
    await (
      await page.request.get(`${working}/api/convert?value=100&from=celsius`)
    ).json(),
  ).toEqual({ value: 212, unit: "fahrenheit" });
  const browserMarker = await page.evaluate(() => {
    const marker = crypto.randomUUID();
    Object.assign(globalThis, { basicHmrMarker: marker });
    return marker;
  });
  const heading = `Basic saved ${runId}`;
  await edit("src/client/App.tsx", "Temperature studio", heading);
  await browserExpect(
    page.getByRole("heading", { name: heading, exact: true }),
  ).toBeVisible({ timeout: 60_000 });
  expect(
    await page.evaluate(
      () =>
        (globalThis as typeof globalThis & { basicHmrMarker?: string })
          .basicHmrMarker,
    ),
  ).toBe(browserMarker);
}
