import { randomBytes } from "node:crypto";
import { expect as playwrightExpect } from "@playwright/test";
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
import {
  cookieProof,
  login,
  logout,
  note,
  openSignup,
  privacy,
  rejectedLogin,
  sessionProof,
  signup,
} from "./app-auth-browser.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { verifyNativeBrowser } from "./native-browser.js";
import { CloudOAuthFlow } from "./oauth.js";
import { createDashboardProject } from "./project-creation.js";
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
function credential(email: string): Credential {
  return { email, password: randomBytes(24).toString("base64url") };
}
// Each selectable test creates its own human, Project and App users. The full
// lifecycle remains an explicit unfiltered test, never an environment shortcut.
let unresolvedOwnership = false;
async function authenticationJourney(scope: "login" | "lifecycle") {
  if (unresolvedOwnership)
    throw new Error(
      "CLEANUP: previous App scenario ownership unresolved; refusing new fixture",
    );
  const runId = `e2e-${randomBytes(6).toString("hex")}`;
  const release = new ProductionReleaseFixture(config);
  await release.connect();
  const candidateFixture = new OptionalDatabaseFixture(release);
  const world: CloudAcceptanceWorld = new CloudAcceptanceWorld(
    config,
    runId,
    (id) => release.cleanupProject(id, world.cloudflare),
  );
  const projects: { id: string; internalId: string }[] = [];
  let creationUnknown = false;
  let phase = "preflight";
  let primary: unknown;
  const cleanupFailures: unknown[] = [];
  const secrets: string[] = [];
  const isolatedContexts: import("@playwright/test").BrowserContext[] = [];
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
      (await client.listTools()).some((tool) => tool.name.includes("accounts")),
    ).toBe(false);
    creationUnknown = true;
    const resource = ProjectResourceSchema.parse(
      await createDashboardProject(
        config.platformUrl,
        oauth.identity().sessionCookie,
        {
          name: `Authentication ${runId}`,
          template: "app",
        },
      ),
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
    await browserExpect(
      dash.getByRole("heading", { name: "Database", exact: true }),
    ).toBeVisible();
    await browserExpect(
      dash.getByRole("button", {
        name: /Create first.*user|Reset first user password/,
      }),
    ).toHaveCount(0);
    expect(
      (await release.inventory(project.internalId)).databases,
    ).toHaveLength(0);
    report("fresh Working ordinary signup and public health");
    const ensured = await call("workspace.ensure", {
      start_development_process: true,
    });
    report("fresh Working exact retained source revision");
    const git = await call("workspace.exec", {
      argv: ["git", "rev-parse", "HEAD"],
    });
    expect(
      typeof git.stdout === "string" && git.stdout.trim() === APP_INITIAL_SHA,
    ).toBe(true);
    expect(Object.hasOwn(ensured ?? {}, "preview_url")).toBe(false);
    const workingCredential = credential(`working-${runId}@example.invalid`);
    secrets.push(workingCredential.password);
    const workingNote = `Working owned note ${runId}`;
    const nativeArgs = () =>
      `const workingCredential=${JSON.stringify(workingCredential)}; const workingNote=${JSON.stringify(workingNote)};`;
    const native = (body: string) =>
      verifyNativeBrowser(
        client,
        project.id,
        'import {signup,sessionProof,openSignup,login,logout,note,privacy,cookieProof,closed} from "./tests/cloud/app-auth-browser.ts"; ' +
          nativeArgs() +
          body,
        secrets,
      );
    const initialNative =
      await native(`const working=page; await working.goto("http://127.0.0.1:5173");
    await openSignup(working);
    const workingOrigin = new URL(working.url()).origin;
    for (const width of [1280, 375, 320]) {
      await working.setViewportSize({ width, height: 812 });
      expect(
        await working.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }

    const workingUserId = await signup(working, workingCredential);
    await cookieProof(working);
    await logout(working);
    const forged = await working.request.post(
      \`\${workingOrigin}/api/auth/sign-in/email\`,
      {
        headers: { Origin: "https://untrusted.example.invalid" },
        data: {
          email: workingCredential.email,
          password: "invalid-fixture-password",
        },
      },
    );
    expect(forged.status()).toBe(403);
    await forged.dispose();
    await working.goto(
      \`\${workingOrigin}/login?redirect=https%3A%2F%2Funtrusted.example.invalid\`,
      { waitUntil: "domcontentloaded" },
    );
    await login(working, workingCredential);
    expect(new URL(working.url()).origin).toBe(workingOrigin);
    expect(await sessionProof(working, workingCredential)).toBe(workingUserId);
    await cookieProof(working);

    await note(working, workingNote);

console.log("NATIVE_RESULT:"+JSON.stringify({workingUserId}));`);
    expect(typeof initialNative?.workingUserId).toBe("string");
    const workingUserId = String(initialNative?.workingUserId);
    expect(workingUserId).toMatch(/^[a-zA-Z0-9-]+$/);
    const verifyClosedSignup = async (
      existing: Credential,
      ownNote: string,
      userId: string,
    ) => {
      report("Working disposable closed signup policy");
      const policy = await read("src/shared/auth-policy.ts");
      expect(policy.includes("PUBLIC_SIGNUP_ENABLED: boolean = true")).toBe(
        true,
      );
      await write(
        "src/shared/auth-policy.ts",
        policy.replace(
          "PUBLIC_SIGNUP_ENABLED: boolean = true",
          "PUBLIC_SIGNUP_ENABLED: boolean = false",
        ),
      );
      await call("workspace.ensure", { start_development_process: true });
      await native(`
await page.goto('http://127.0.0.1:5173/login');
await closed(page);
await login(page,${JSON.stringify(existing)});
expect(await sessionProof(page,${JSON.stringify(existing)})).toBe(${JSON.stringify(userId)});
await browserExpect(page.getByRole('listitem').filter({hasText:${JSON.stringify(ownNote)}})).toBeVisible();
`);
      await write("src/shared/auth-policy.ts", policy);
      await call("workspace.ensure", { start_development_process: true });
      // On an uncertain operation or failed assertion, discard this disposable
      // Project through receipt cleanup; never issue speculative restoration.
    };
    if (scope === "login") {
      await verifyClosedSignup(workingCredential, workingNote, workingUserId);
      await native(
        `await page.goto("http://127.0.0.1:5173"); await login(page,workingCredential); await privacy(page,[workingCredential.password]);`,
      );
      report("independent ordinary login passed");
    } else {
      report("Working ordinary second user in isolated context");
      const secondCredential = credential(`second-${runId}@example.invalid`);
      secrets.push(secondCredential.password);
      const secondNote = `Second private ${runId}`;
      const secondNative =
        await native(`const secondCredential=${JSON.stringify(secondCredential)}; const secondNote=${JSON.stringify(secondNote)};      const secondUser = page;
const working = await browser.newPage();
await working.goto("http://127.0.0.1:5173"); await login(working,workingCredential);
const workingOrigin="http://127.0.0.1:5173";
      await secondUser.goto(\`\${workingOrigin}/login\`, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      await openSignup(secondUser);

      const secondUserId = await signup(secondUser, secondCredential);
      expect(secondUserId !== ${JSON.stringify(workingUserId)}).toBe(true);
      await browserExpect(
        secondUser.getByRole("listitem").filter({ hasText: workingNote }),
      ).toHaveCount(0);

      await note(secondUser, secondNote);
      const forgedOwnership = await secondUser.evaluate(async (userId) => {
        const response = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "forged owner", user_id: userId }),
        });
        return response.status;
      }, ${JSON.stringify(workingUserId)});
      expect(forgedOwnership).toBe(400);
      await working.reload();
      await browserExpect(
        working.getByRole("listitem").filter({ hasText: secondNote }),
      ).toHaveCount(0);
console.log("NATIVE_RESULT:"+JSON.stringify({secondUserId}));`);
      expect(typeof secondNative?.secondUserId).toBe("string");
      const secondUserId = String(secondNative?.secondUserId);
      expect(secondUserId).toMatch(/^[a-zA-Z0-9-]+$/);
      report("source+user+owned note checkpoint and physical replacement");
      const firstId = await save();
      const checkpoint = await world.postgres.currentDevelopmentCheckpoint(
        project.internalId,
      );
      expect(checkpoint.checkpoint.snapshotId !== null).toBe(true);
      const savedPolicy = await read("src/shared/auth-policy.ts");
      await world.cloudflare.destroyPhysicalState(project.internalId);
      const recovered = await call("workspace.ensure", {
        start_development_process: true,
      });
      expect(Object.hasOwn(recovered ?? {}, "preview_url")).toBe(false);
      expect(recovered).toMatchObject({
        workspace: { status: "ready" },
      });
      await native(`await page.goto('http://127.0.0.1:5173'); await login(page,workingCredential);
await browserExpect(page.getByRole('listitem').filter({hasText:workingNote})).toBeVisible();
expect(await sessionProof(page,workingCredential)).toBe(${JSON.stringify(workingUserId)});`);
      const restoredGit = await call("workspace.exec", {
        argv: ["git", "rev-parse", "HEAD"],
      });
      expect(
        typeof restoredGit.stdout === "string" &&
          restoredGit.stdout.trim() === checkpoint.source.commitSha,
      ).toBe(true);
      expect(await read("src/shared/auth-policy.ts")).toBe(savedPolicy);
      await native(`await page.goto('http://127.0.0.1:5173'); await login(page,${JSON.stringify(secondCredential)});
expect(await sessionProof(page,${JSON.stringify(secondCredential)})).toBe(${JSON.stringify(secondUserId)});
await browserExpect(page.getByRole('listitem').filter({hasText:${JSON.stringify(secondNote)}})).toBeVisible();
await browserExpect(page.getByRole('listitem').filter({hasText:workingNote})).toHaveCount(0);`);
      report("first exact Live release and secret metadata");
      const first = await waitRelease(firstId);
      const liveUrl = (await production()).production_url;
      if (!liveUrl) throw new Error("PRODUCT: Live URL absent");
      const liveContext = await context.browser()?.newContext();
      if (!liveContext) throw new Error("FIXTURE: browser missing");
      isolatedContexts.push(liveContext);
      const live = await liveContext.newPage();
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
      await openSignup(live);
      await rejectedLogin(live, workingCredential);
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
      report("independent Live ordinary signup");
      expect(first.databaseId).toBeTruthy();
      const liveCredential = credential(`live-${runId}@example.invalid`);
      secrets.push(liveCredential.password);
      const liveUserId = await signup(live, liveCredential);
      await cookieProof(live);
      expect(liveUserId !== workingUserId && liveUserId !== secondUserId).toBe(
        true,
      );
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: workingNote }),
      ).toHaveCount(0);
      await browserExpect(
        live.getByRole("listitem").filter({ hasText: secondNote }),
      ).toHaveCount(0);
      const liveNote = `Live owned note ${runId}`;
      await note(live, liveNote);
      await logout(live);
      await login(live, liveCredential);
      await native(
        `await page.goto('http://127.0.0.1:5173'); await login(page,workingCredential); await browserExpect(page.getByRole('listitem').filter({hasText:${JSON.stringify(liveNote)}})).toHaveCount(0);`,
      );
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
      expect(server.includes("app.onError(appErrorHandler);")).toBe(true);
      const second = await waitRelease(await save());
      const secondCheckpoint =
        await world.postgres.currentDevelopmentCheckpoint(project.internalId);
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
      await login(live, liveCredential);
      expect(await sessionProof(live, liveCredential)).toBe(liveUserId);
      await verifyClosedSignup(secondCredential, secondNote, secondUserId);
      report("retired dashboard and Platform endpoints");
      for (const origin of [dashboard, config.platformUrl]) {
        const base =
          origin === dashboard ? "/api/projects" : "/v1/control-panel/projects";
        for (const target of ["working", "live"]) {
          for (const suffix of ["", "/first-user", "/reset-password"]) {
            const response = await dash.request.fetch(
              `${origin}${base}/${project.id}/accounts/${target}${suffix}`,
              {
                method: suffix ? "POST" : "GET",
                ...(suffix
                  ? {
                      data: {
                        email: "retired-route@example.invalid",
                        password: "retired-route-fixture-password",
                        expected_version: 0,
                      },
                    }
                  : {}),
                maxRedirects: 0,
              },
            );
            expect(response.status()).toBe(404);
            expect(response.headers()["set-cookie"]).toBeUndefined();
            expect(response.headers().location).toBeUndefined();
            const body = await response.text();
            expect(
              secrets.every((value) => !body.includes(value)) &&
                !body.includes("retired-route-fixture-password"),
            ).toBe(true);
            if (origin === config.platformUrl)
              expect(JSON.parse(body)).toMatchObject({
                code: "request.not_found",
                retry: "never",
              });
            await response.dispose();
          }
        }
      }
      for (const page of [live]) {
        for (const suffix of ["first-user", "status", "reset"]) {
          const status = await page.evaluate(
            async (path) =>
              (
                await fetch(`/api/internal/accounts/${path}`, {
                  method: path === "status" ? "GET" : "POST",
                  headers: { "Content-Type": "application/json" },
                  ...(path === "status" ? {} : { body: "{}" }),
                })
              ).status,
            suffix,
          );
          expect(status).toBe(404);
        }
      }
      await dash.goto(`${dashboard}/account/security`);
      await browserExpect(
        dash.getByLabel("Current password", { exact: true }),
      ).toBeVisible();
      await dash.goto(settings);
      await browserExpect(
        dash.getByRole("heading", { name: "Database", exact: true }),
      ).toBeVisible();
      await native(`await page.goto('http://127.0.0.1:5173'); await login(page,workingCredential); expect(await sessionProof(page,workingCredential)).toBe(${JSON.stringify(workingUserId)}); await privacy(page,[workingCredential.password]);
for(const suffix of ['first-user','status','reset']) { expect((await page.request.fetch('http://127.0.0.1:5173/api/internal/accounts/'+suffix,{method:suffix==='status'?'GET':'POST',data:{}})).status()).toBe(404); }`);
      expect(await sessionProof(live, liveCredential)).toBe(liveUserId);
      await native(
        `await page.goto("http://127.0.0.1:5173"); await login(page,workingCredential); await privacy(page,[workingCredential.password]);`,
      );
      await privacy(live, secrets);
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
          sourceRef: APP_SOURCE_REF,
          firstDeploymentId: first.deploymentId,
          firstCheckpointId: checkpoint.checkpoint.id,
          firstSourceSha: checkpoint.source.commitSha,
          secondCheckpointId: secondCheckpoint.checkpoint.id,
          secondSourceSha: secondCheckpoint.source.commitSha,
          databaseId: second.databaseId,
          passed: true,
        }),
      );
    }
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
    for (const isolated of isolatedContexts) {
      try {
        await isolated.close();
      } catch {
        cleanupFailures.push(
          new Error("CLEANUP: isolated App context unresolved"),
        );
      }
    }
    cleanupFailures.push(
      ...(await cleanupAcceptance(world, release, projects, creationUnknown)),
    );
  }
  if (cleanupFailures.length) {
    unresolvedOwnership = true;
    throw new AggregateError(
      cleanupFailures,
      "CLEANUP: App authentication ownership unresolved",
    );
  }
  // Suppress Playwright/Vitest raw error rendering: it may include credentials
  // in locator call logs or comparisons. Only fixed phase/IDs go to diagnostics.
  if (primary)
    throw new Error(
      `APP_AUTH: failed at ${phase}; private error details withheld`,
    );
}
describe("hosted authenticated App v1", () => {
  it("proves ordinary signup and keyboard login independently", () =>
    authenticationJourney("login"));
  it("proves App-owned Working/Live isolation, recovery and release continuity", () =>
    authenticationJourney("lifecycle"));
});
