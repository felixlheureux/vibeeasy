import { expect, type Page } from "@playwright/test";

// Observe actual Phaser objects through browser response instrumentation only.
// Retained Project source, source SHA and published asset bytes remain unchanged.
export async function observeGame(page: Page) {
  const scripts: { bytes: number; path: string }[] = [];
  await page.addInitScript(() =>
    Object.assign(globalThis, { observedGames: [] }),
  );
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "script") return route.continue();
    const response = await route.fetch();
    const body = await response.text();
    if (scripts.length < 32)
      scripts.push({
        bytes: Buffer.byteLength(body),
        path: new URL(response.url()).pathname,
      });
    const instrumented = body.replace(
      /new ([\w$]+(?:\.[\w$]+)*)\.Game\(/,
      "new (class extends $1.Game { constructor(...args) { super(...args); globalThis.observedGames.push(this); } })(",
    );
    await route.fulfill({ response, body: instrumented });
  });
  return scripts;
}

interface ObservedGame {
  canvas: HTMLCanvasElement;
  loop: { running: boolean };
  events: { eventNames(): unknown[] };
  scene: {
    getScene(key: string): {
      player: {
        x: number;
        y: number;
        body: { velocity: { x: number; y: number } };
      };
      round: { score: number; remainingMs: number; outcome: string };
    };
  };
}
declare global {
  var observedGames: ObservedGame[];
}
export async function state(page: Page) {
  return page.evaluate(() => {
    const game = globalThis.observedGames.at(-1);
    if (!game) throw new Error("No observed Phaser game");
    const scene = game.scene.getScene("Game");
    return { x: scene.player.x, y: scene.player.y, ...scene.round };
  });
}
export async function start(page: Page, restart = false) {
  await page.locator(restart ? "#restart" : "#start").click();
  await expect(page.locator("#status")).toHaveText(
    "Collect the gold stars. Dodge the pink sentries.",
  );
  await expect
    .poll(async () => {
      const current = await state(page);
      return current.x === 320 && current.y === 240 && current.score === 0;
    })
    .toBe(true);
}
export async function play(page: Page) {
  await expect(page.locator("#game canvas")).toHaveCount(1);
  await expect(page.locator("#start")).toBeEnabled();
  await start(page);
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await state(page)).score).toBeGreaterThan(0);
  await page.keyboard.up("ArrowUp");
  await start(page, true);
  await page.locator("#pause").click();
  const paused = await state(page);
  // Observe rendered frames instead of a timer sleep.
  await page.evaluate(`new Promise(resolve => {
    let frames = 0;
    const next = () => ++frames === 12 ? resolve() : requestAnimationFrame(next);
    requestAnimationFrame(next);
  })`);
  expect(await state(page)).toEqual(paused);
  await page.locator("#pause").click();
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(340);
  await page.keyboard.up("d");
  // Actual Chromium window focus and lifecycle, without synthetic DOM events.
  const lifecycle = await page.context().newCDPSession(page);
  const { windowId } = await lifecycle.send("Browser.getWindowForTarget");
  try {
    await lifecycle.send("Emulation.setFocusEmulationEnabled", {
      enabled: false,
    });
    await lifecycle.send("Browser.setWindowBounds", {
      windowId,
      bounds: { windowState: "minimized" },
    });
    await expect(page.locator("#status")).toContainText("Paused");
    const hidden = await state(page);
    await lifecycle.send("Page.setWebLifecycleState", { state: "frozen" });
    await lifecycle.send("Page.setWebLifecycleState", { state: "active" });
    await lifecycle.send("Browser.setWindowBounds", {
      windowId,
      bounds: { windowState: "normal" },
    });
    await page.bringToFront();
    expect(await state(page)).toEqual(hidden);
    await expect(page.locator("#pause")).toHaveText("Resume");
  } finally {
    await lifecycle.send("Page.setWebLifecycleState", { state: "active" });
    await lifecycle.send("Browser.setWindowBounds", {
      windowId,
      bounds: { windowState: "normal" },
    });
    await lifecycle.detach();
  }
  await page.locator("#pause").click();
  await start(page, true);

  const cdp = await page.context().newCDPSession(page);
  let touchActive = false;
  try {
    await cdp.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });
    for (const viewport of [
      { width: 375, height: 812 },
      { width: 812, height: 375 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
      await expect(page.locator("#game canvas")).toBeVisible();
      const canvas = await page.locator("#game canvas").boundingBox();
      expect(canvas?.width).toBeLessThanOrEqual(viewport.width);
      await page.locator("#controls").scrollIntoViewIfNeeded();
      const points = [];
      for (const [index, direction] of ["right", "down"].entries()) {
        const box = await page
          .getByRole("button", { name: `Move ${direction}`, exact: true })
          .boundingBox();
        if (!box) throw new Error("Touch control missing");
        expect(box.y).toBeGreaterThanOrEqual(0);
        // Reachability is the actual gesture center; browser scrolling rounds pixels.
        expect(box.y + box.height / 2).toBeLessThanOrEqual(viewport.height);
        points.push({
          id: index + 1,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        });
      }
      await start(page, true);
      await page.locator("#controls").scrollIntoViewIfNeeded();
      // Scroll/start can move controls; reacquire actual gesture coordinates.
      for (const [index, direction] of ["right", "down"].entries()) {
        const box = await page
          .getByRole("button", { name: `Move ${direction}`, exact: true })
          .boundingBox();
        if (!box) throw new Error("Touch control missing");
        points[index] = {
          id: index + 1,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        };
      }
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: points,
      });
      touchActive = true;
      await expect
        .poll(async () => {
          const s = await state(page);
          return s.x > 325 && s.y > 245;
        })
        .toBe(true);
      // Restart while both pointers remain held; fresh round clears those sources.
      await start(page, true);
      const stopped = await state(page);
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const after = await state(page);
      expect(after.x).toBe(stopped.x);
      expect(after.y).toBe(stopped.y);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      touchActive = false;
    }
  } finally {
    if (touchActive)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchCancel",
        touchPoints: [],
      });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await cdp.detach();
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, true);
  // Observe the real round ending (sentry collision or deadline), then restart.
  await expect(page.locator("#status")).toHaveText(
    "Round over. Choose Restart to try again.",
    { timeout: 40_000 },
  );
  expect((await state(page)).outcome).toBe("lost");
  await start(page, true);
}
