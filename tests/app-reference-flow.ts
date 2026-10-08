import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { chromium, expect } from "@playwright/test";

const exec = promisify(execFile);
const fixture = await mkdtemp(join(tmpdir(), "vibeeasy-app-reference-"));
const checkout = join(fixture, "source");
const persist = join(fixture, "d1");
let server: ReturnType<typeof spawn> | undefined;
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let output = "";

async function command(args: string[]) {
  await exec("corepack", ["pnpm", ...args], {
    cwd: checkout,
    env: {
      ...process.env,
      VIBEEASY_APP_ORIGIN: "http://127.0.0.1:5173",
      CI: "true",
      WRANGLER_SEND_METRICS: "false",
    },
    timeout: 60_000,
  });
}
async function start() {
  server = spawn(join(checkout, "node_modules/.bin/vite"), [], {
    cwd: checkout,
    env: {
      ...process.env,
      VIBEEASY_APP_ORIGIN: "http://127.0.0.1:5173",
      BETTER_AUTH_SECRET: "local-fixture-only-secret-with-32-characters",
      VIBEEASY_D1_PERSIST_PATH: persist,
      WRANGLER_SEND_METRICS: "false",
    },
    stdio: "pipe",
  });
  for (const stream of [server.stdout, server.stderr]) {
    stream?.on("data", (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-8000);
    });
  }
  await expect
    .poll(
      async () => {
        if (server?.exitCode !== null)
          throw new Error(`Vite exited: ${output}`);
        try {
          return (await fetch("http://127.0.0.1:5173/health")).status;
        } catch {
          return 0;
        }
      },
      { timeout: 30_000 },
    )
    .toBe(200);
}
async function stop() {
  const child = server;
  server = undefined;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise<void>((done, reject) => {
    const deadline = setTimeout(
      () => reject(new Error("Owned Vite did not exit")),
      10_000,
    );
    child.once("exit", () => {
      clearTimeout(deadline);
      done();
    });
    child.kill("SIGTERM");
  });
}

try {
  await cp(resolve("templates/app"), checkout, {
    recursive: true,
    filter: (path) =>
      !path
        .split("/")
        .some((part) =>
          ["node_modules", "dist", ".wrangler", ".vite"].includes(part),
        ),
  });
  await command(["install", "--frozen-lockfile"]);
  await command(["check"]);
  await command([
    "exec",
    "wrangler",
    "d1",
    "migrations",
    "apply",
    "DB",
    "--local",
    `--persist-to=${persist}`,
  ]);
  await start();
  browser = await chromium.launch();
  const page = await browser.newPage();
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/notes"))
      posts++;
  });
  let releaseRead: (() => void) | undefined;
  const readBarrier = new Promise<void>((done) => {
    releaseRead = done;
  });
  await page.route("**/api/notes", async (route) => {
    await readBarrier;
    await route.continue();
  });
  await page.goto("http://127.0.0.1:5173");
  await expect(page).toHaveURL("http://127.0.0.1:5173/login");
  await expect(
    page.getByRole("textbox", { name: "What’s on your mind?" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create account" })).toHaveCount(
    1,
  );
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: join(fixture, `login-${colorScheme}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Create account" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Enter a valid email address.",
  );
  await page.getByLabel("Name", { exact: true }).fill("Fixture");
  await page.getByLabel("Email", { exact: true }).fill("fixture@app.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fixture-password-123");
  await page.getByLabel("Confirm password").fill("fixture-password-123");
  await page.getByLabel("Confirm password").press("Enter");
  await expect(page.getByRole("status")).toHaveText("Loading notes…");
  releaseRead?.();
  await expect(page.getByText("No notes yet.", { exact: false })).toBeVisible();
  await page.unroute("**/api/notes");
  const input = page.getByRole("textbox", { name: "What’s on your mind?" });
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Write a note first.");
  assert.equal(posts, 0);
  await input.fill("   ");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Write a note first.");
  assert.equal(posts, 0);

  let releaseWrite: (() => void) | undefined;
  const writeBarrier = new Promise<void>((done) => {
    releaseWrite = done;
  });
  await page.route("**/api/notes", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch(); // actual Hono/Drizzle/D1 write precedes the held acknowledgement
    await writeBarrier;
    await route.fulfill({ response });
  });
  await input.fill("  A saved idea 🌱  ");
  await input.press("Enter");
  await expect(page.getByRole("button", { name: "Adding…" })).toBeDisabled();
  await expect(input).toBeDisabled();
  // A second form submission while the real write awaits acknowledgement must be ignored.
  await page
    .locator("form")
    .evaluate((form) =>
      form.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true }),
      ),
    );
  assert.equal(posts, 1);
  releaseWrite?.();
  await expect(page.getByRole("listitem")).toHaveText("A saved idea 🌱");
  await expect(input).toHaveValue("");
  assert.equal(posts, 1);
  await page.unroute("**/api/notes");
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveText("A saved idea 🌱");

  // Independent server validation is reachable through the real browser API.
  const rejected = await page.request.post("http://127.0.0.1:5173/api/notes", {
    data: { text: "" },
  });
  assert.equal(rejected.status(), 400);
  assert.deepEqual(await rejected.json(), { error: { code: "invalid_input" } });

  // Controlled response fixtures prove UI failures; successful requests above use the real server.
  await page.route("**/api/notes", (route) =>
    route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "invalid_input" } }),
    }),
  );
  await input.fill("rejected note");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Check your note and try again.",
  );
  await expect(input).toHaveValue("rejected note");
  await page.unroute("**/api/notes");

  // A lost acknowledgement after a real accepted write is unknown, never a replay.
  const beforeLost = posts;
  await page.route("**/api/notes", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    assert.equal((await route.fetch()).status(), 201);
    await route.abort("failed");
  });
  await input.fill("accepted despite lost response");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toHaveText(
    "Could not confirm the save. Refresh notes before adding it again.",
  );
  assert.equal(posts, beforeLost + 1);
  await expect(input).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Add note", exact: true }),
  ).toBeEnabled();
  await page.unroute("**/api/notes");
  await page.getByRole("button", { name: "Refresh notes" }).click();
  await expect(page.getByRole("listitem").first()).toHaveText(
    "accepted despite lost response",
  );
  assert.equal(posts, beforeLost + 1);

  // Schema-invalid responses cannot replace cached authoritative rows.
  await page.route("**/api/notes", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ notes: [{ id: "wrong", text: "SQL private" }] }),
    }),
  );
  await page.getByRole("button", { name: "Refresh notes" }).click();
  await expect(
    page.getByText("Could not load notes. Try refreshing."),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("listitem").first()).toHaveText(
    "accepted despite lost response",
  );
  await expect(page.getByText("SQL private")).toHaveCount(0);
  await page.unroute("**/api/notes");
  await page.getByRole("button", { name: "Refresh notes" }).click();
  await expect(
    page.getByText("Could not load notes. Try refreshing."),
  ).toHaveCount(0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 375, height: 812 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.screenshot({
    path: join(fixture, "notes-mobile.png"),
    fullPage: true,
  });
  await stop();
  await start();
  await page.reload();
  await expect(page.getByRole("listitem").first()).toHaveText(
    "accepted despite lost response",
  );
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await page.goto("http://127.0.0.1:5173/signup");
  await expect(page).toHaveURL("http://127.0.0.1:5173/");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  const secondContext = await browser.newContext();
  try {
    const second = await secondContext.newPage();
    await second.goto("http://127.0.0.1:5173/signup");
    await second.getByLabel("Name", { exact: true }).fill("Second");
    await second.getByLabel("Email", { exact: true }).fill("second@app.test");
    await second
      .getByLabel("Password", { exact: true })
      .fill("second-password-123");
    await second.getByLabel("Confirm password").fill("second-password-123");
    await second.getByLabel("Confirm password").press("Enter");
    await expect(
      second.getByText("No notes yet.", { exact: false }),
    ).toBeVisible();
    await second
      .getByRole("textbox", { name: "What’s on your mind?" })
      .fill("Second user private note");
    await second.getByRole("button", { name: "Add note", exact: true }).click();
    await expect(second.getByRole("listitem")).toHaveText(
      "Second user private note",
    );
    await page.getByRole("button", { name: "Refresh notes" }).click();
    await expect(page.getByRole("listitem")).toHaveCount(2);
    await expect(page.getByText("Second user private note")).toHaveCount(0);
  } finally {
    await secondContext.close();
  }
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:5173/login");
  await expect(page.getByRole("listitem")).toHaveCount(0);
  assert.equal(
    (await page.request.get("http://127.0.0.1:5173/api/notes")).status(),
    401,
  );
  await page.getByLabel("Email", { exact: true }).fill("fixture@app.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("fixture-password-123");
  await page.getByLabel("Password", { exact: true }).press("Enter");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  assert.deepEqual(failures, []);
  console.log(
    "Standalone frozen install/pnpm check; real browser signup/login/session/logout and two-user isolation, authenticated Notes/API/D1/Query, pending/duplicate/validation/error/unknown outcomes, mobile themes and D1 restart passed.",
  );
} finally {
  await browser?.close();
  await stop();
  await rm(fixture, { recursive: true, force: true });
  console.log("Owned browser, Vite and temporary source/D1 cleaned up.");
}
