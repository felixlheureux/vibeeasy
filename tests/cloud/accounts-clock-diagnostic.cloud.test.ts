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

describe("temporary signed Accounts receiver-clock diagnostic", () => {
  it("observes receiver time and fixed identity checks on a disposable Project", async () => {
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
      report("temporary signed receiver clock observation");
      const protocolPath = "src/server/accounts/protocol.ts";
      const protocol = await read(protocolPath);
      const needle = "  const config = VerifierSchema.parse(projection);";
      expect(protocol.split(needle).length).toBe(2);
      let observedProtocol = protocol.replace(needle, `${needle}
  console.info("VE_ACCOUNT_CLOCK issued_delta=" + (envelope.issued_at - now) + " expiry_delta=" + (envelope.expires_at - now) + " config_match=" + (config.project_id === envelope.project_id && config.target === envelope.target && config.origin === envelope.origin) + " origin_match=" + (url.origin === config.origin && url.pathname === INTERNAL_ACCOUNTS_PATH && !url.search));`);
      const verify = "  return crypto.subtle.verify(";
      const verified = "    await signingBytes(envelope),\n  );\n}";
      expect(observedProtocol.split(verify).length).toBe(2);
      expect(observedProtocol.split(verified).length).toBe(2);
      observedProtocol = observedProtocol.replace(verify,"  const valid = await crypto.subtle.verify(").replace(verified,"    await signingBytes(envelope),\n  );\n  console.info(\"VE_ACCOUNT_SIGNATURE valid=\" + valid);\n  return valid;\n}");
      await write(protocolPath,observedProtocol);
      const routePath = "src/server/routes/internal-accounts.ts";
      let routeSource = await read(routePath);
      const declaration = "const [, consumed] = await c.env.DB.batch([";
      const nonce = "      ).bind(envelope.nonce, envelope.expires_at, envelope.expires_at),\n    ]);";
      expect(routeSource.split(declaration).length).toBe(2);
      expect(routeSource.split(nonce).length).toBe(2);
      routeSource = routeSource.replace(declaration,"const [, consumed, nonceClock] = await c.env.DB.batch([").replace(nonce,"      ).bind(envelope.nonce, envelope.expires_at, envelope.expires_at),\n      c.env.DB.prepare(\"SELECT CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) AS clock\"),\n    ]);\n    console.info(\"VE_ACCOUNT_NONCE count=\" + consumed.results.length + \" sql_expiry_delta=\" + (envelope.expires_at - Number(nonceClock.results[0]?.clock))); ");
      await write(routePath,routeSource);
      await call("workspace.ensure");
      await working.reload();
      await closed(working);
      const statuses: {httpStatus:number; state:unknown; reason:unknown}[] = [];
      for(let attempt = 0; attempt < 32; attempt++) {
        const response = await dash.request.get(`${dashboard}/api/projects/${project.id}/accounts/working`);
        const status = await response.json();
        statuses.push({httpStatus:response.status(),state:status.state,reason:status.reason});
        await response.dispose();
      }
      const logs = JSON.stringify(await call("workspace.logs", {limit:100}));
      const clocks = logs.match(/VE_ACCOUNT_[A-Z_]+(?: [a-z_]+=(?:-?\d+|true|false))+/g) ?? [];
      console.info("ACCOUNT_CLOCK_DIAGNOSTIC",JSON.stringify({runId,projectId:project.id,statuses,clocks:clocks.slice(0,96)}));
      expect(clocks.length > 0).toBe(true);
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
