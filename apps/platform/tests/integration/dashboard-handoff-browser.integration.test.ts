import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { type Browser, chromium, type Page } from "@playwright/test";
import { ControlPanelIdentitySchema, newUuidV7 } from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createDb,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import authApp from "../../../auth/src/index.js";
import { handleControlPanel } from "../../../control-panel/src/worker.js";

// Only the unused Sandbox runtime is substituted. Auth, DB, facade and identity are real.
vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import { createApiApp } from "../../src/http/api.js";

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const email = `handoff-browser-${newUuidV7()}@example.invalid`;
const signupEmail = `handoff-signup-${newUuidV7()}@example.invalid`;
const deniedEmail = `handoff-denied-${newUuidV7()}@example.invalid`;
const otherEmail = `handoff-browser-${newUuidV7()}@example.invalid`;
const password = "valid-browser-fixture-password";
let authBase: string;
let dashboard: string;
let env: Parameters<typeof authApp.request>[2];
let browser: Browser;
let authUnavailable = false;
let discardFinish = false;
let lastFinish: string;
const cookieObservations: {
  authHasDashboardProof: boolean;
  finishHasSession: boolean;
}[] = [];
const platform = createApiApp();

const assets =
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owned dashboard fixture</title><main><h1>Dashboard fixture</h1><form method="post" action="/api/auth/start"><label>Destination<input name="returnPath" value="/getting-started?assistant=gemini"></label><button>Start Auth sign-in</button></form><form method="post" action="/api/sign-out"><button>Sign out</button></form></main></html>';

const server = createServer(async (incoming, outgoing) => {
  try {
    const host = incoming.headers.host;
    if (host !== new URL(authBase).host && host !== new URL(dashboard).host) {
      outgoing.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers))
      if (value)
        headers.set(key, Array.isArray(value) ? value.join(", ") : value);
    const request = new Request(
      new URL(incoming.url ?? "/", `http://${host}`),
      {
        method: incoming.method,
        headers,
        ...(chunks.length ? { body: Buffer.concat(chunks) } : {}),
      },
    );
    const isAuth = host === new URL(authBase).host;
    const path = new URL(request.url).pathname;
    if (isAuth && path === "/dashboard/sign-in")
      cookieObservations.push({
        authHasDashboardProof:
          headers.get("Cookie")?.includes("ve_dashboard_handoff=") ?? false,
        finishHasSession: false,
      });
    if (!isAuth && path === "/api/auth/finish") {
      lastFinish = request.url;
      cookieObservations.push({
        authHasDashboardProof: false,
        finishHasSession:
          headers.get("Cookie")?.includes("session_token=") ?? false,
      });
    }
    const response = isAuth
      ? await authApp.request(request, {}, env)
      : await handleControlPanel(request, {
          DASHBOARD_URL: dashboard,
          PLATFORM_URL: "http://localhost:8787",
          BETTER_AUTH_URL: authBase,
          PLATFORM: {
            fetch: async (forwarded) =>
              platform.request(forwarded, {}, {
                ...env,
                AUTH: {
                  fetch: (authRequest: Request) =>
                    authUnavailable
                      ? Promise.reject(new Error("fixture_auth_unavailable"))
                      : authApp.request(authRequest, {}, env),
                },
              } as never),
          },
          ASSETS: {
            fetch: async () =>
              new Response(assets, {
                headers: { "Content-Type": "text/html" },
              }),
          },
        });
    if (!isAuth && path === "/api/auth/finish" && discardFinish) {
      discardFinish = false;
      outgoing
        .writeHead(503, { "Content-Type": "text/html" })
        .end("Owned fixture discarded the committed response");
      return;
    }
    outgoing.writeHead(response.status, {
      ...Object.fromEntries(response.headers),
      "set-cookie": response.headers.getSetCookie(),
    });
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500).end("Owned handoff fixture failed");
  }
});

async function start(
  page: Page,
  destination = "/getting-started?assistant=gemini",
) {
  await page.goto(dashboard);
  await page.getByLabel("Destination").fill(destination);
  await page.getByRole("button", { name: "Start Auth sign-in" }).click();
  await page
    .locator('form[action="/dashboard/sign-in"], [role="alert"]')
    .first()
    .waitFor();
}
async function signIn(
  page: Page,
  chosenEmail = email,
  chosenPassword = password,
) {
  await page.getByLabel("Email", { exact: true }).fill(chosenEmail);
  await page.getByLabel("Password", { exact: true }).fill(chosenPassword);
  await page.getByRole("button", { name: "Login", exact: true }).click();
  await page.waitForLoadState();
}
async function identity(page: Page) {
  return page.evaluate(async () => (await fetch("/api/identity")).status);
}

describe("real browser Auth-to-dashboard continuation on separate hosts", () => {
  beforeAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const port = (server.address() as AddressInfo).port;
    authBase = `http://auth.localhost:${port}`;
    dashboard = `http://dash.localhost:${port}`;
    env = {
      HYPERDRIVE: { connectionString: inject("databaseUrl") },
      BETTER_AUTH_URL: authBase,
      DASHBOARD_URL: dashboard,
      BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
      MCP_RESOURCE_URL: "http://localhost:8787/mcp",
    } as never;
    for (const actorEmail of [email, otherEmail]) {
      await createBetaAdmission(db, { email: actorEmail });
      const signup = await authApp.request(
        `${authBase}/api/auth/sign-up/email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: authBase },
          body: JSON.stringify({
            name: "Handoff browser",
            email: actorEmail,
            password,
          }),
        },
        env,
      );
      expect(signup.status).toBe(200);
    }
    await createBetaAdmission(db, { email: signupEmail });
    browser = await chromium.launch({ headless: true });
  });
  afterAll(async () => {
    await browser?.close();
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    for (const actorEmail of [email, otherEmail, signupEmail, deniedEmail]) {
      const user = await db.query.user.findFirst({
        where: eq(schema.user.email, actorEmail),
      });
      if (user) {
        const workspace = await resolveUserWorkspace(db, user.id);
        if (workspace)
          await db
            .delete(schema.workspaces)
            .where(eq(schema.workspaces.id, workspace.id));
        await db.delete(schema.user).where(eq(schema.user.id, user.id));
      }
      await db
        .delete(schema.betaAdmissions)
        .where(eq(schema.betaAdmissions.email, actorEmail));
    }
    await db.$client.end();
  });

  it("preserves a deep link, retries invalid credentials, isolates host cookies and removes private access on logout", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await start(page);
      expect(new URL(page.url()).origin).toBe(authBase);
      const initialIntent = new URL(page.url()).searchParams.get("intent");
      await page
        .getByRole("button", { name: "Login with Apple", exact: true })
        .click();
      await page
        .getByRole("status")
        .filter({ hasText: "Apple login is not available yet." })
        .waitFor();
      expect(await page.locator('[name="intent"]').inputValue()).toBe(
        initialIntent,
      );
      await signIn(page, email, "wrong-password");
      await page.getByRole("alert").waitFor();
      await signIn(page);
      await page.waitForURL(`${dashboard}/getting-started?assistant=gemini`);
      expect(await identity(page)).toBe(200);
      const sessions = (await context.cookies()).filter((cookie) =>
        cookie.name.includes("session_token"),
      );
      expect(sessions.map((cookie) => cookie.domain).sort()).toEqual([
        "auth.localhost",
        "dash.localhost",
      ]);
      expect(
        sessions.every(
          (cookie) => cookie.httpOnly && cookie.sameSite === "Lax",
        ),
      ).toBe(true);
      expect(
        cookieObservations.every(
          (entry) => !entry.authHasDashboardProof && !entry.finishHasSession,
        ),
      ).toBe(true);
      expect(await page.evaluate(() => document.cookie)).not.toContain(
        "session_token",
      );
      expect((await context.request.get(lastFinish)).status()).toBe(401);
      // Existing Auth session uses explicit Continue, without redundant credentials.
      await start(page, "/getting-started");
      expect(await page.getByLabel("Email", { exact: true }).count()).toBe(0);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL(`${dashboard}/getting-started`);
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL(`${dashboard}/`);
      expect(await identity(page)).toBe(401);
      // Auth's host cookie still exists, but its shared DB session was revoked.
      await start(page);
      await page.getByLabel("Email", { exact: true }).waitFor();
    } finally {
      await context.close();
    }
  }, 30_000);

  it("fails closed for a foreign browser and external returns, and recovers after Auth outage", async () => {
    const owner = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const foreign = await browser.newContext();
    try {
      const page = await owner.newPage();
      await start(page, "//evil.example.invalid");
      const foreignPage = await foreign.newPage();
      expect((await foreignPage.goto(page.url()))?.status()).toBe(401);
      await signIn(page);
      await page.waitForURL(`${dashboard}/`);
      expect(await identity(page)).toBe(200);
      expect((await foreign.request.get(lastFinish)).status()).toBe(401);
      authUnavailable = true;
      await start(page);
      await page.getByRole("alert").waitFor();
      expect(new URL(page.url()).origin).toBe(dashboard);
      authUnavailable = false;
      await page.getByRole("link", { name: "Return to dashboard" }).click();
      await start(page, "/getting-started");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL(`${dashboard}/getting-started`);
      expect(await identity(page)).toBe(200);
      await start(page);
      const intent = new URL(page.url()).searchParams.get("intent");
      if (!intent) throw new Error("Missing owned intent");
      await db
        .update(schema.dashboardHandoffs)
        .set({ expiresAt: new Date(0) })
        .where(eq(schema.dashboardHandoffs.id, intent));
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("alert").waitFor();
      await page.getByRole("link", { name: "Return to dashboard" }).click();
      await start(page, "/getting-started");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL(`${dashboard}/getting-started`);
      expect(await identity(page)).toBe(200);
    } finally {
      authUnavailable = false;
      await owner.close();
      await foreign.close();
    }
  }, 30_000);

  it("recovers a dropped committed response through a fresh intent and removes duplicate credential ingress", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await start(page);
      discardFinish = true;
      await signIn(page);
      await page.waitForURL((url) => url.pathname === "/api/auth/finish");
      expect(await identity(page)).toBe(401);
      expect((await context.request.get(lastFinish)).status()).toBe(401);
      await start(page, "/getting-started");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.waitForURL(`${dashboard}/getting-started`);
      expect(await identity(page)).toBe(200);
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL(`${dashboard}/`);
      expect(
        (
          await context.request.post(`${dashboard}/api/sign-in`, {
            form: { email, password },
          })
        ).status(),
      ).toBe(404);
      expect(await identity(page)).toBe(401);
    } finally {
      discardFinish = false;
      await context.close();
    }
  }, 30_000);

  it("creates an admitted account after switching pages, preserves deep link, and uses the real Vega theme on mobile", async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    try {
      const page = await context.newPage();
      await start(page);
      const intent = new URL(page.url()).searchParams.get("intent");
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      expect(new URL(page.url()).searchParams.get("intent")).toBe(intent);
      await page.getByRole("link", { name: "Sign in", exact: true }).click();
      expect(new URL(page.url()).searchParams.get("intent")).toBe(intent);
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      expect(await page.locator('input:not([type="hidden"])').count()).toBe(2);
      expect(await page.getByLabel("Email").count()).toBe(1);
      // Actual compiled shared theme, not an approximation or a screenshot fixture.
      await page.evaluate(() => document.fonts.ready);
      const visual = await page.evaluate(() => ({
        background: getComputedStyle(document.body)
          .getPropertyValue("--background")
          .trim(),
        font: getComputedStyle(document.body).fontFamily,
        cardWidth: document
          .querySelector('[data-slot="card"]')
          ?.getBoundingClientRect().width,
        overflow: document.documentElement.scrollWidth > innerWidth,
        button: getComputedStyle(
          document.querySelector<HTMLButtonElement>('button[type="submit"]') ??
            document.body,
        ).backgroundImage,
      }));
      expect(visual.background).toBe("oklch(97.02% 0 0)");
      expect(visual.font).toContain("Inter Variable");
      expect(visual.cardWidth).toBe(342);
      expect(visual.overflow).toBe(false);
      expect(visual.button).toContain("linear-gradient");
      await page.getByLabel("Email").focus();
      await page.keyboard.type(signupEmail);
      await page.keyboard.press("Tab");
      await page.keyboard.type(password);
      await page.keyboard.press("Enter");
      await page.waitForURL(`${dashboard}/getting-started?assistant=gemini`);
      expect(await identity(page)).toBe(200);
      const user = await db.query.user.findFirst({
        where: eq(schema.user.email, signupEmail),
      });
      expect(user?.name).toBe("VibeEasy user");
      if (!user) throw new Error("Expected signup account");
      expect(await resolveUserWorkspace(db, user.id)).toBeTruthy();
    } finally {
      await context.close();
    }
  }, 30_000);

  it("denies unadmitted signup without reaching the dashboard or dropping continuation", async () => {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await start(page);
      await page.getByRole("link", { name: "Sign up", exact: true }).click();
      const intent = new URL(page.url()).searchParams.get("intent");
      await page.getByLabel("Email").fill(deniedEmail);
      await page.getByLabel("Password").fill(password);
      await page
        .getByRole("button", { name: "Create Account", exact: true })
        .click();
      await page.getByRole("alert").waitFor();
      expect(await page.locator('input[name="intent"]').inputValue()).toBe(
        intent,
      );
      expect(await page.getByLabel("Password").inputValue()).toBe("");
      expect(
        (await context.cookies()).some((cookie) =>
          cookie.name.includes("session_token"),
        ),
      ).toBe(false);
      expect(
        await db.query.user.findFirst({
          where: eq(schema.user.email, deniedEmail),
        }),
      ).toBeUndefined();
    } finally {
      await context.close();
    }
  }, 30_000);

  it("does not replace a live dashboard account with a mismatched Auth-origin account", async () => {
    const owner = await browser.newContext();
    const other = await browser.newContext();
    try {
      const page = await owner.newPage();
      const otherPage = await other.newPage();
      await start(page);
      await signIn(page);
      await page.waitForURL(`${dashboard}/getting-started?assistant=gemini`);
      const original = ControlPanelIdentitySchema.parse(
        await page.evaluate(async () => (await fetch("/api/identity")).json()),
      ).accountScope;
      await start(otherPage);
      await signIn(otherPage, otherEmail);
      await otherPage.waitForURL(
        `${dashboard}/getting-started?assistant=gemini`,
      );
      // Establish the mismatch fixture with real, independently issued Auth cookies.
      await owner.addCookies(
        (await other.cookies()).filter(
          (cookie) => cookie.domain === "auth.localhost",
        ),
      );
      await start(page);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByRole("alert").waitFor();
      await page.getByRole("link", { name: "Return to dashboard" }).click();
      const current = ControlPanelIdentitySchema.parse(
        await page.evaluate(async () => (await fetch("/api/identity")).json()),
      ).accountScope;
      expect(current).toBe(original);
    } finally {
      await owner.close();
      await other.close();
    }
  }, 30_000);
});
