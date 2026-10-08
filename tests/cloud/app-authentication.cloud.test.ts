import { randomBytes } from "node:crypto";
import { setTimeout as waitForRetryAfter } from "node:timers/promises";
import { type Page, expect as playwrightExpect } from "@playwright/test";
import { getEnvironmentConfig } from "@vibeeasy/config";
import {
  DeploymentResourceSchema,
  ProductionResourceSchema,
  ProjectResourceSchema,
  parseId,
} from "@vibeeasy/contracts";
import { schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../apps/platform/src/projects/templates/registry.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { OptionalDatabaseFixture } from "./providers/optional-database.js";
import { ProductionReleaseFixture } from "./providers/production-release.js";
import { cleanupAcceptance, failureEvidence } from "./release-acceptance.js";

const config = cloudTestConfig();
const dashboard = getEnvironmentConfig("development").dashboardUrl;
const browserTimeoutMs = 35_000;
const browserExpect = playwrightExpect.configure({ timeout: browserTimeoutMs });
const releaseMs = 630_000;
const convergenceMs = 150_000;

// Test credentials exist only transiently in this private browser harness. Never
// place them in MCP, source, screenshots, traces, assertions or diagnostic output.
type Credential = { email: string; password: string };
async function credential(
  page: Page,
  target: "working" | "live",
  email: string,
): Promise<Credential> {
  const password = await page
    .getByRole("region", {
      name: target === "working" ? "Working · Private" : "Live · Public",
    })
    .locator("code")
    .textContent();
  expect(
    typeof password === "string" && /^[A-Za-z0-9_-]{32}$/.test(password),
  ).toBe(true);
  return { email, password: password ?? "" };
}
// A 429 is a known pre-auth rejection, never an uncertain credential mutation.
// Simulate one explicit user resubmission after the provider-declared backoff.
async function submitSignIn(page: Page, keyboard: boolean) {
  const submit = async () => {
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).origin === new URL(page.url()).origin &&
          new URL(response.url()).pathname === "/api/auth/sign-in/email" &&
          response.request().method() === "POST",
        { timeout: browserTimeoutMs },
      ),
      keyboard
        ? page.getByLabel("Password", { exact: true }).press("Enter")
        : page.getByRole("button", { name: "Sign in", exact: true }).click(),
    ]);
    return response;
  };
  let response = await submit();
  if (response.status() === 429) {
    const retryAfter = Number(response.headers()["retry-after"]);
    // Pinned Better Auth's sign-in rule is three requests per ten seconds.
    expect(
      Number.isSafeInteger(retryAfter) && retryAfter > 0 && retryAfter <= 10,
    ).toBe(true);
    await browserExpect(page.getByRole("alert")).toHaveText(
      "Too many attempts. Try again later.",
    );
    console.info(
      "APP_AUTH_RATE_LIMIT",
      JSON.stringify({ status: 429, retryAfter }),
    );
    // This is protocol backoff from an observed response, not a readiness sleep.
    await waitForRetryAfter(retryAfter * 1000);
    response = await submit();
  }
  return response.status();
}
async function login(page: Page, input: Credential) {
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  expect(await submitSignIn(page, true)).toBe(200);
  await browserExpect(
    page.getByRole("heading", { name: "Notes", exact: true }),
  ).toBeVisible();
}
async function rejectedLogin(page: Page, input: Credential) {
  await page.getByLabel("Email", { exact: true }).fill(input.email);
  await page.getByLabel("Password", { exact: true }).fill(input.password);
  expect(await submitSignIn(page, false)).toBe(401);
  await browserExpect(page.getByRole("alert")).toHaveText(
    "Email or password is incorrect.",
  );
}
async function logout(page: Page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
}
async function note(page: Page, text: string) {
  await page.getByLabel("What’s on your mind?").fill(text);
  await page.getByRole("button", { name: "Add note", exact: true }).click();
  await browserExpect(
    page.getByRole("listitem").filter({ hasText: text }),
  ).toBeVisible();
}
async function privacy(page: Page, secrets: string[]) {
  expect(
    await page.evaluate((values) => {
      const storage = JSON.stringify({ ...localStorage, ...sessionStorage });
      return values.every((value) => !storage.includes(value));
    }, secrets),
  ).toBe(true);
}
async function cookieProof(page: Page) {
  const cookies = await page.context().cookies(page.url());
  const session = cookies.find(
    (cookie) => cookie.name === "__Secure-vibeeasy-app.session_token",
  );
  expect(
    Boolean(
      session?.httpOnly &&
        session.secure &&
        session.sameSite === "Lax" &&
        session.domain === new URL(page.url()).hostname,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => !document.cookie.includes("session_token")),
  ).toBe(true);
}
async function closed(page: Page) {
  await browserExpect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await browserExpect(
    page.getByRole("link", { name: "Create account", exact: true }),
  ).toHaveCount(0);
  const statuses = await page.evaluate(async () => {
    const health = await fetch("/health");
    const notes = await fetch("/api/notes");
    const signup = await fetch("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Closed",
        email: "closed@example.invalid",
        password: "closed-signup-fixture-password",
      }),
    });
    const internal = await fetch("/api/internal/accounts/first-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return {
      health: health.status,
      healthy: JSON.stringify(await health.json()) === '{"status":"ok"}',
      notes: notes.status,
      signup: signup.status,
      internal: internal.status,
    };
  });
  expect(statuses).toMatchObject({
    health: 200,
    healthy: true,
    notes: 401,
    signup: 400,
  });
  expect(statuses.internal >= 400).toBe(true);
}

// Acceptance-only browser fault: reject before delivery or hide a real response.
// Callback errors are recorded and the intercepted request always settles; raw
// Playwright call logs never escape asynchronously into credential diagnostics.
async function loseReply(
  page: Page,
  url: string,
  delivered: boolean,
  before?: () => Promise<void>,
) {
  let requests = 0;
  let valid = true;
  const statuses: number[] = [];
  await page.route(url, async (route) => {
    requests++;
    try {
      if (delivered) {
        await before?.();
        const response = await route.fetch({
          timeout: 60_000,
          maxRedirects: 0,
          maxRetries: 0,
        });
        try {
          const status = response.status();
          statuses.push(status);
          if (!(before ? [200, 204, 409].includes(status) : status === 204))
            valid = false;
          if ((await response.body()).byteLength > (status === 204 ? 0 : 4096))
            valid = false;
        } finally {
          await response.dispose();
        }
      }
    } catch (error) {
      valid = false;
      console.info(
        "APP_FAULT_INJECTION_DIAGNOSTIC",
        JSON.stringify({
          statuses,
          transport:
            error instanceof Error && /ECONNRESET/.test(error.message)
              ? "ECONNRESET"
              : error instanceof Error && /Timeout|timeout/.test(error.message)
                ? "timeout"
                : "request_failed",
        }),
      );
    } finally {
      try {
        await route.abort("failed");
      } catch {
        valid = false;
      }
    }
  });
  return {
    count: () => requests,
    valid: () => valid,
    statuses,
    remove: () => page.unroute(url),
  };
}

describe("hosted authenticated App v1", () => {
  it("proves dashboard Working/Live accounts, uncertainty, recovery and release continuity", async () => {
    const runId = `e2e-${randomBytes(6).toString("hex")}`;
    const release = new ProductionReleaseFixture(config);
    const candidateFixture = new OptionalDatabaseFixture(release, runId);
    const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
      config,
      runId,
      (id) => release.cleanupProject(id, world.cloudflare),
    );
    const projects: { id: string; internalId: string }[] = [];
    let creationUnknown = false;
    let phase = "preflight";
    let primary: unknown;
    let cleanupFailures: unknown[] = [];
    const secrets: string[] = [];
    const consoleMessages: string[] = [];
    const report = (value: string) => {
      phase = value;
      console.info(
        "APP_AUTH_PHASE",
        JSON.stringify({ runId, phase, projectId: projects[0]?.id }),
      );
    };
    try {
      await release.preflight();
      const catalog = await release.db.query.projectTemplateVersions.findFirst({
        where: eq(schema.projectTemplateVersions.id, APP_VERSION_ID),
      });
      expect(catalog?.sourceRef).toBe(APP_SOURCE_REF);
      await world.cloudflare.verifyNativeTarget();
      report("public fresh App create");
      const oauth = await CloudOAuthFlow.create(
        config.authUrl,
        runId,
        world.postgres,
        (email) => {
          world.userEmail = email;
        },
      );
      world.workspaceId = (
        await world.postgres.personalWorkspace(oauth.email)
      ).internalId;
      world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
      const client = world.client;
      expect(
        (await client.listTools()).some((tool) =>
          tool.name.includes("accounts"),
        ),
      ).toBe(false);
      creationUnknown = true;
      const resource = ProjectResourceSchema.parse(
        await client.callTool("projects.create", {
          name: `Authentication ${runId}`,
          template: "app",
        }),
      );
      const project = {
        id: resource.id,
        internalId: parseId("project", resource.id),
      };
      projects.push(project);
      creationUnknown = false;
      world.projectId = project.internalId;
      await release.recordProjects([project.internalId]);
      const call = (name: string, args: Record<string, unknown> = {}) =>
        client.callTool(name, { project_id: project.id, ...args });
      const read = async (path: string) => {
        const result = await call("workspace.read", { path });
        if (typeof result.content !== "string")
          throw new Error("PRODUCT: missing source");
        return result.content;
      };
      const write = (path: string, content: string) =>
        call("workspace.write", { path, content });
      const production = async () =>
        ProductionResourceSchema.parse(await call("production.inspect"));
      const save = async () => {
        await call("workspace.checkpoint", {
          message: `App authentication ${runId}`,
        });
        const desired = (await production()).desired;
        if (!desired)
          throw new Error("PRODUCT: checkpoint did not request release");
        return desired.id;
      };
      const waitRelease = async (id: string) => {
        const inspect = async () =>
          DeploymentResourceSchema.parse(
            await call("deployments.inspect", { deployment_id: id }),
          );
        await expect
          .poll(async () => (await inspect()).status, {
            timeout: releaseMs,
            interval: 1000,
          })
          .toMatch(/^(succeeded|failed|cancelled|superseded|reconciling)$/);
        const result = await inspect();
        expect(result.status).toBe("succeeded");
        expect((await production()).current?.id).toBe(id);
        return candidateFixture.candidate(
          project.internalId,
          parseId("deployment", id),
        );
      };
      report("dashboard passive Settings before compute/release");
      const context = await world.browser.getContext();
      context.setDefaultTimeout(60_000);
      context.setDefaultNavigationTimeout(60_000);
      const dash = await world.browser.newPage();
      dash.on("console", (message) => {
        if (consoleMessages.length < 100)
          consoleMessages.push(message.text().slice(0, 1024));
      });
      await dash.goto(dashboard);
      const human = oauth.identity();
      await dash.getByLabel("Email", { exact: true }).fill(human.email);
      await dash.getByLabel("Password", { exact: true }).fill(human.password);
      await dash.getByRole("button", { name: "Login", exact: true }).click();
      await browserExpect(
        dash.getByRole("heading", { name: "Projects", exact: true }),
      ).toBeVisible();
      const settings = `${dashboard}/projects/${project.id}/settings`;
      await dash.goto(settings);
      const workingRegion = dash.getByRole("region", {
        name: "Working · Private",
      });
      const liveRegion = dash.getByRole("region", { name: "Live · Public" });
      await browserExpect(
        liveRegion.getByText("No Live app has been released yet."),
      ).toBeVisible();
      await browserExpect(
        liveRegion.getByRole("button", { name: "Create first Live user" }),
      ).toBeDisabled();
      expect(
        (await release.inventory(project.internalId)).databases,
      ).toHaveLength(0);
      report("fresh Working closed signup and public health");
      const ensured = await call("workspace.ensure");
      report("fresh Working exact retained source revision");
      const git = await call("workspace.exec", {
        argv: ["git", "rev-parse", "HEAD"],
      });
      expect(
        typeof git.stdout === "string" && git.stdout.trim() === APP_INITIAL_SHA,
      ).toBe(true);
      expect(typeof ensured.preview_url).toBe("string");
      const working = await world.browser.newPage();
      report("fresh Working browser navigation");
      await working.goto(String(ensured.preview_url), {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      report("fresh Working closed signup and public health assertions");
      await closed(working);
      const workingOrigin = new URL(working.url()).origin;
      report("dashboard Working account readiness after ensure");
      await dash.reload();
      await browserExpect(
        workingRegion.getByRole("button", { name: "Create first user" }),
      ).toBeEnabled();
      for (const width of [1280, 375, 320]) {
        await dash.setViewportSize({ width, height: 812 });
        expect(
          await dash.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await working.setViewportSize({ width, height: 812 });
        expect(
          await working.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
      let workingEmail = `working-${runId}@example.invalid`;
      const createUrl = `${dashboard}/api/projects/${project.id}/accounts/working/first-user`;
      // Opening a dashboard tab broadcasts identity admission and deliberately
      // clears credentials in existing tabs. Admit both tabs before generating
      // either pending password, then race their real account writes.
      const competitor = await world.browser.newPage();
      await competitor.goto(settings);
      const competitorRegion = competitor.getByRole("region", {
        name: "Working · Private",
      });
      await competitorRegion
        .getByRole("button", { name: "Create first user", exact: true })
        .click();
      await competitorRegion
        .getByLabel("Name", { exact: true })
        .fill("Competing first user");
      const competitorEmail = `competitor-${runId}@example.invalid`;
      await competitorRegion
        .getByLabel("Email", { exact: true })
        .fill(competitorEmail);
      report("undelivered create and explicit exact-password retry");
      const undelivered = await loseReply(dash, createUrl, false);
      await workingRegion
        .getByRole("button", { name: "Create first user", exact: true })
        .click();
      await workingRegion
        .getByLabel("Name", { exact: true })
        .fill("Working first user");
      await workingRegion
        .getByLabel("Email", { exact: true })
        .fill(workingEmail);
      await workingRegion
        .getByRole("button", { name: "Create account", exact: true })
        .click();
      await browserExpect(
        workingRegion.getByRole("button", { name: "Retry same credentials" }),
      ).toBeVisible();
      expect(undelivered.count()).toBe(1);
      expect(undelivered.valid()).toBe(true);
      await undelivered.remove();
      report("concurrent different first users with committed response loss");
      let arrivals = 0;
      const barrier = async () => {
        arrivals++;
        await expect
          .poll(() => arrivals, { timeout: 40_000, interval: 50 })
          .toBe(2);
      };
      const delivered = await loseReply(dash, createUrl, true, barrier);
      const competitorReply = await loseReply(
        competitor,
        createUrl,
        true,
        barrier,
      );
      await Promise.all([
        workingRegion
          .getByRole("button", { name: "Retry same credentials" })
          .click(),
        competitorRegion
          .getByRole("button", { name: "Create account", exact: true })
          .click(),
      ]);
      await browserExpect(
        workingRegion.getByText(/Account status cannot confirm this password/),
      ).toBeVisible();
      await browserExpect(
        competitorRegion.getByText(
          /Account status cannot confirm this password/,
        ),
      ).toBeVisible();
      expect(
        [...delivered.statuses, ...competitorReply.statuses].filter(
          (status) => status === 204,
        ),
      ).toHaveLength(1);
      const primaryCredential = await credential(dash, "working", workingEmail);
      const competitorCredential = await credential(
        competitor,
        "working",
        competitorEmail,
      );
      secrets.push(primaryCredential.password, competitorCredential.password);
      const workingCredential =
        delivered.statuses[0] === 204
          ? primaryCredential
          : competitorCredential;
      const rejectedCredential =
        delivered.statuses[0] === 204
          ? competitorCredential
          : primaryCredential;
      workingEmail = workingCredential.email;
      await workingRegion
        .getByRole("button", { name: "Check account status" })
        .click();
      expect(delivered.count()).toBe(1);
      expect(delivered.valid()).toBe(true);
      expect(competitorReply.valid()).toBe(true);
      expect(competitorReply.count()).toBe(1);
      await rejectedLogin(working, rejectedCredential);
      const forged = await working.request.post(
        `${workingOrigin}/api/auth/sign-in/email`,
        {
          headers: { Origin: "https://untrusted.example.invalid" },
          data: { email: workingEmail, password: "invalid-fixture-password" },
        },
      );
      expect(forged.status()).toBe(403);
      await forged.dispose();
      await working.goto(
        `${workingOrigin}/login?redirect=https%3A%2F%2Funtrusted.example.invalid`,
        { waitUntil: "domcontentloaded" },
      );
      await login(working, workingCredential);
      expect(new URL(working.url()).origin).toBe(workingOrigin);
      report("Working keyboard sign-in, cookie and origin proof");
      await cookieProof(working);
      await workingRegion
        .getByRole("button", {
          name: "I verified in the app; discard pending password",
        })
        .click();
      await delivered.remove();
      await competitorReply.remove();
      await competitor.close();
      await dash.reload();
      await browserExpect(
        workingRegion.getByText(`First account: ${workingEmail}`, {
          exact: true,
        }),
      ).toBeVisible();
      await browserExpect(workingRegion.locator("code")).toHaveCount(0);
      report("Working reset: preserved session and new-login password proof");
      const workingNote = `Working owned note ${runId}`;
      await note(working, workingNote);
      await workingRegion
        .getByRole("button", { name: "Reset first user password" })
        .click();
      await workingRegion.getByRole("checkbox").check();
      await workingRegion
        .getByRole("button", { name: "Reset password", exact: true })
        .click();
      await browserExpect(
        workingRegion.getByText(/Password reset\. Save this password/),
      ).toBeVisible();
      const resetWorking = await credential(dash, "working", workingEmail);
      secrets.push(resetWorking.password);
      expect(resetWorking.password !== workingCredential.password).toBe(true);
      await working.reload();
      await browserExpect(
        working.getByRole("listitem").filter({ hasText: workingNote }),
      ).toBeVisible();
      await logout(working);
      await rejectedLogin(working, workingCredential);
      await login(working, resetWorking);
      await workingRegion
        .getByRole("button", { name: "Dismiss credentials" })
        .click();
      await privacy(dash, secrets);
      report("source+user+owned note checkpoint and physical replacement");
      const firstId = await save();
      const checkpoint = await world.postgres.currentDevelopmentCheckpoint(
        project.internalId,
      );
      expect(checkpoint.checkpoint.snapshotId !== null).toBe(true);
      await world.cloudflare.destroyPhysicalState(project.internalId);
      await call("workspace.ensure");
      await working.goto(String((await call("workspace.ensure")).preview_url), {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      if (
        await working
          .getByRole("heading", { name: "Sign in", exact: true })
          .isVisible()
      )
        await login(working, resetWorking);
      await browserExpect(
        working.getByRole("listitem").filter({ hasText: workingNote }),
      ).toBeVisible();
      report("first exact Live release and secret metadata");
      const first = await waitRelease(firstId);
      const liveUrl = (await production()).production_url;
      if (!liveUrl) throw new Error("PRODUCT: Live URL absent");
      const live = await world.browser.newPage();
      await expect
        .poll(
          async () => {
            const response = await live.request.get(`${liveUrl}/health`, {
              timeout: 45_000,
            });
            const status = response.status();
            await response.dispose();
            return status;
          },
          { timeout: convergenceMs, interval: 1000 },
        )
        .toBe(200);
      await live.goto(liveUrl, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      await closed(live);
      await rejectedLogin(live, resetWorking);
      const inspectBindings = async (candidate: typeof first) => {
        const response = (await release.request(
          `/workers/dispatch/namespaces/${candidate.namespace}/scripts/${candidate.scriptName}/settings`,
        )) as {
          settings?: { bindings?: Record<string, unknown>[] };
          bindings?: Record<string, unknown>[];
        };
        const bindings = (response.settings ?? response).bindings ?? [];
        const secret = bindings.filter(
          (binding) => binding.name === "BETTER_AUTH_SECRET",
        );
        expect(
          secret.length === 1 &&
            secret[0]?.type === "secret_text" &&
            !secret[0]?.text &&
            !secret[0]?.value,
        ).toBe(true);
        expect(
          bindings.find((binding) => binding.name === "VIBEEASY_APP_ORIGIN")
            ?.text === new URL(liveUrl).origin,
        ).toBe(true);
        expect(
          bindings.some(
            (binding) => binding.name === "VIBEEASY_APP_AUTH_ROOT_SECRET",
          ),
        ).toBe(false);
      };
      await inspectBindings(first);
      report("dashboard separate Live first user and password");
      await dash.reload();
      await browserExpect(
        liveRegion.getByRole("button", { name: "Create first Live user" }),
      ).toBeEnabled();
      const liveEmail = workingEmail;
      await liveRegion
        .getByRole("button", { name: "Create first Live user" })
        .click();
      await liveRegion
        .getByLabel("Name", { exact: true })
        .fill("Live first user");
      await liveRegion.getByLabel("Email", { exact: true }).fill(liveEmail);
      await liveRegion
        .getByRole("button", { name: "Create account", exact: true })
        .click();
      await browserExpect(
        liveRegion.getByText(/Account created\. Save this password/),
      ).toBeVisible();
      const liveCredential = await credential(dash, "live", liveEmail);
      secrets.push(liveCredential.password);
      expect(liveCredential.password !== resetWorking.password).toBe(true);
      await dash
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"], {
          origin: dashboard,
        });
      await liveRegion
        .getByRole("button", { name: "Copy credentials" })
        .click();
      expect(
        await dash.evaluate(
          async (input) =>
            (await navigator.clipboard.readText()) ===
            `Email: ${input.email}\nPassword: ${input.password}`,
          liveCredential,
        ),
      ).toBe(true);
      await dash.evaluate(() => navigator.clipboard.writeText(""));
      await login(live, liveCredential);
      await cookieProof(live);
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: workingNote }),
      ).toHaveCount(0);
      const liveNote = `Live owned note ${runId}`;
      await note(live, liveNote);
      await browserExpect(
        working.getByRole("listitem").filter({ hasText: liveNote }),
      ).toHaveCount(0);
      await liveRegion
        .getByRole("button", { name: "Dismiss credentials" })
        .click();
      report("committed Live reset reply loss remains unknown");
      const resetUrl = `${dashboard}/api/projects/${project.id}/accounts/live/reset-password`;
      const lostReset = await loseReply(dash, resetUrl, true);
      await liveRegion
        .getByRole("button", { name: "Reset first user password" })
        .click();
      await liveRegion.getByRole("checkbox").check();
      await liveRegion
        .getByRole("button", { name: "Reset password", exact: true })
        .click();
      await browserExpect(
        liveRegion.getByText(/Account status cannot confirm this password/),
      ).toBeVisible();
      const resetLive = await credential(dash, "live", liveEmail);
      secrets.push(resetLive.password);
      await liveRegion
        .getByRole("button", { name: "Check account status" })
        .click();
      expect(lostReset.count()).toBe(1);
      if (!lostReset.valid())
        console.info(
          "APP_RESET_ACK_DIAGNOSTIC",
          JSON.stringify({ statuses: lostReset.statuses }),
        );
      expect(lostReset.valid()).toBe(true);
      await live.reload();
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: liveNote }),
      ).toBeVisible();
      await logout(live);
      await rejectedLogin(live, liveCredential);
      await login(live, resetLive);
      await liveRegion
        .getByRole("button", {
          name: "I verified in the app; discard pending password",
        })
        .click();
      await lostReset.remove();
      report("code-only release keeps Live D1/session/users/note");
      const server = await read("src/server/index.ts");
      await write(
        "src/server/index.ts",
        server.replace(
          "app.onError(appErrorHandler);",
          `app.onError(appErrorHandler);
app.use("*", async (c, next) => { await next(); c.header("X-Acceptance-Revision", "${runId}"); });`,
        ),
      );
      const second = await waitRelease(await save());
      expect(second.databaseId).toBe(first.databaseId);
      await inspectBindings(second);
      await expect
        .poll(
          async () => {
            const response = await live.request.get(`${liveUrl}/health`, {
              timeout: 45_000,
            });
            const revision = response.headers()["x-acceptance-revision"];
            await response.dispose();
            return revision;
          },
          { timeout: convergenceMs, interval: 1000 },
        )
        .toBe(runId);
      await live.reload();
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: liveNote }),
      ).toBeVisible();
      await logout(live);
      await login(live, resetLive);
      report("Working disposable source signup policy and two-user isolation");
      const policy = await read("src/shared/auth-policy.ts");
      expect(policy.includes("PUBLIC_SIGNUP_ENABLED: boolean = false")).toBe(
        true,
      );
      await write(
        "src/shared/auth-policy.ts",
        policy.replace(
          "PUBLIC_SIGNUP_ENABLED: boolean = false",
          "PUBLIC_SIGNUP_ENABLED: boolean = true",
        ),
      );
      await call("workspace.ensure");
      // Another isolated browser context avoids inheriting Working's user cookie.
      const isolated = await (await world.browser.getContext())
        .browser()
        ?.newContext();
      if (!isolated) throw new Error("FIXTURE: browser missing");
      try {
        // Public preview capability grants Project preview access only; transfer
        // the reserved preview cookie, never an application or human session.
        const previewCookies = (
          await working.context().cookies(workingOrigin)
        ).filter((cookie) => cookie.name === "__Host-ve_preview");
        expect(previewCookies).toHaveLength(1);
        await isolated.addCookies(previewCookies);
        const secondUser = await isolated.newPage();
        await secondUser.goto(`${workingOrigin}/signup`, {
          waitUntil: "domcontentloaded",
          timeout: 60_000,
        });
        await browserExpect(
          secondUser.getByRole("heading", {
            name: "Create account",
            exact: true,
          }),
        ).toBeVisible();
        const secondPassword = await secondUser.evaluate(() => {
          const bytes = crypto.getRandomValues(new Uint8Array(24));
          return btoa(String.fromCharCode(...bytes))
            .replaceAll("+", "-")
            .replaceAll("/", "_");
        });
        secrets.push(secondPassword);
        await secondUser
          .getByLabel("Name", { exact: true })
          .fill("Second user");
        await secondUser
          .getByLabel("Email", { exact: true })
          .fill(`second-${runId}@example.invalid`);
        await secondUser
          .getByLabel("Password", { exact: true })
          .fill(secondPassword);
        await secondUser
          .getByLabel("Confirm password", { exact: true })
          .fill(secondPassword);
        await secondUser
          .getByRole("button", { name: "Create account", exact: true })
          .click();
        await browserExpect(
          secondUser.getByRole("heading", { name: "Notes", exact: true }),
        ).toBeVisible();
        await browserExpect(
          secondUser.getByRole("listitem").filter({ hasText: workingNote }),
        ).toHaveCount(0);
        await note(secondUser, `Second private ${runId}`);
        await working.reload();
        await browserExpect(
          working
            .getByRole("listitem")
            .filter({ hasText: `Second private ${runId}` }),
        ).toHaveCount(0);
      } finally {
        await isolated.close();
        await write("src/shared/auth-policy.ts", policy);
        await call("workspace.ensure");
      }
      await privacy(dash, secrets);
      expect(
        consoleMessages.every((message) =>
          secrets.every((value) => !message.includes(value)),
        ),
      ).toBe(true);
      const logs = JSON.stringify(await call("workspace.logs", { limit: 50 }));
      expect(secrets.every((value) => !logs.includes(value))).toBe(true);
      await dash.reload();
      await browserExpect(dash.locator("code")).toHaveCount(0);
      console.info(
        "APP_AUTH_ACCEPTANCE",
        JSON.stringify({
          runId,
          projectId: project.id,
          deploymentId: second.deploymentId,
          passed: true,
        }),
      );
    } catch (error) {
      primary = error;
      console.error(
        "APP_AUTH_FAILURE",
        JSON.stringify({
          runId,
          phase,
          projectId: projects[0]?.id,
          ...failureEvidence(error),
        }),
      );
    } finally {
      cleanupFailures = await cleanupAcceptance(
        world,
        release,
        projects,
        creationUnknown,
      );
    }
    if (cleanupFailures.length)
      throw new AggregateError(
        cleanupFailures,
        "CLEANUP: App authentication ownership unresolved",
      );
    // Suppress Playwright/Vitest raw error rendering: it may include credentials
    // in locator call logs or comparisons. Only fixed phase/IDs go to diagnostics.
    if (primary)
      throw new Error(
        `APP_AUTH: failed at ${phase}; private error details withheld`,
      );
  });
});
