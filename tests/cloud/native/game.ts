import { readFile, writeFile } from "node:fs/promises";
import { expect as browserExpect, expect, type Page } from "@playwright/test";
import { observeGame, play, start } from "../game-browser.js";

async function edit(path: string, oldText: string, newText: string) {
  const source = await readFile(path, "utf8");
  expect(source.split(oldText)).toHaveLength(2);
  await writeFile(path, source.replace(oldText, newText));
}
export async function verifyLocal(page: Page, runId: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.name));
  await observeGame(page);
  await page.goto("http://127.0.0.1:5173", { waitUntil: "domcontentloaded" });
  await play(page);
  expect(
    await (
      await page.request.get(`${new URL(page.url()).origin}/health`)
    ).json(),
  ).toEqual({ status: "ok" });
  const marker = `Ready ${runId}. Choose Start to play.`;
  const oldText = "Ready. Choose Start to play.";
  const browserMarker = await page.evaluate(() => {
    const value = crypto.randomUUID();
    Object.assign(globalThis, { gameHmrMarker: value });
    return value;
  });
  await edit("src/game/create-game.ts", oldText, marker);
  await browserExpect(page.locator("#status")).toHaveText(marker, {
    timeout: 60_000,
  });
  await browserExpect(page.locator("#game canvas")).toHaveCount(1);
  expect(
    await page.evaluate(
      () =>
        (globalThis as typeof globalThis & { gameHmrMarker?: string })
          .gameHmrMarker,
    ),
  ).toBe(browserMarker);
  expect(
    await page.evaluate(() => ({
      count: observedGames.length,
      old: observedGames.slice(0, -1).map((game) => ({
        attached: game.canvas?.isConnected ?? false,
        running: game.loop.running,
        events: game.events.eventNames().length,
      })),
    })),
  ).toEqual({
    count: 2,
    old: [{ attached: false, running: false, events: 0 }],
  });
  await start(page);
  await page.locator("#pause").click();
  await browserExpect(page.locator("#pause")).toHaveText("Resume");
  await page.locator("#pause").click();
  await browserExpect(page.locator("#pause")).toHaveText("Pause");
  expect(errors).toEqual([]);
}
