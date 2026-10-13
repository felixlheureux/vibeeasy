import { env } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import { deriveGeneratedAppAuthSecret } from "../../../src/projects/generated-app-auth-secret.js";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  PLAYWRIGHT_MODULE,
  PROJECT_DIR,
  VERIFICATION_DIR,
} from "../../../src/sandbox/native-io.js";
import {
  getDevServerStartupEvidence,
  runCommand,
} from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

it("authenticates native Chromium and canonical preview against one exact Working App/D1 without restart", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const deadline = new OperationDeadline(180_000);
  const run = `${VERIFICATION_DIR}/${id}`;
  const preview = "https://app.test";
  try {
    const manager = new WorkspaceManager();
    let ready: Awaited<ReturnType<WorkspaceManager["ensure"]>>;
    try {
      const source = {
        branch: "vibeeasy/dev",
        databaseEnabled: true,
        accountsEnabled: true,
        template: {
          versionId: APP_VERSION_ID,
          sourceRef: APP_SOURCE_REF,
          bootstrapAllowed: true,
          continuityBootstrapAllowed: true,
        },
      };
      const auth = {
        origin: preview,
        secret: await deriveGeneratedAppAuthSecret(
          "native-fixture-only-root-secret-at-least-32-bytes",
          parseProjectId(formatProjectId(id)),
          "working",
        ),
        identity: "a".repeat(64),
      };
      const prepared = await manager.ensure(sandbox, source, { deadline });
      expect(prepared.dev_process_id).toBeNull();
      const generation = await sandbox.inspectGeneration(deadline.deadlineMs);
      if (!generation) throw Error("Missing generation");
      ready = await sandbox.startActiveDevelopmentProcess(
        generation,
        source,
        deadline.deadlineMs,
        auth,
      );
      const reused = await sandbox.startActiveDevelopmentProcess(
        generation,
        source,
        deadline.deadlineMs,
        auth,
      );
      expect(reused.dev_process_id).toBe(ready.dev_process_id);
    } catch (error) {
      if (error instanceof Error) {
        const evidence = getDevServerStartupEvidence(error);
        if (evidence)
          throw new Error(`App startup: ${JSON.stringify(evidence)}`, {
            cause: error,
          });
      }
      throw error;
    }
    expect(ready.head_sha).toBe(APP_INITIAL_SHA);
    const roleBefore = await sandbox.inspectRole("dev");
    await sandbox.mkdir(run, deadline.deadlineMs);
    const script = `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from ${JSON.stringify(PLAYWRIGHT_MODULE)};
const run = ${JSON.stringify(run)}, origin = ${JSON.stringify(LOCAL_APP_ORIGIN)};
const context = await chromium.launchPersistentContext(run + '/profile', { channel: 'chromium', headless: true });
const page = context.pages()[0];
page.setDefaultTimeout(10000);
try {
  await page.goto(origin + '/signup');
  await page.getByLabel('Name', { exact: true }).fill('Native fixture');
  await page.getByLabel('Email', { exact: true }).fill('native@app.test');
  await page.getByLabel('Password', { exact: true }).fill('native-password-123');
  await page.getByLabel('Confirm password').fill('native-password-123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.getByRole('textbox', { name: 'What’s on your mind?' }).waitFor();
  const session = await page.request.get(origin + '/api/auth/get-session');
  assert.equal(session.status(), 200);
  assert.ok((await session.json()).user.id);
  const cookies = await context.cookies();
  const cookie = cookies.find(c => c.name === 'vibeeasy-app.session_token');
  assert.ok(cookie && cookie.httpOnly && !cookie.secure && cookie.sameSite === 'Lax');
  assert.equal(cookie.domain, '127.0.0.1');
  await page.getByRole('textbox', { name: 'What’s on your mind?' }).fill('Native same Working data');
  await page.getByRole('button', { name: 'Add note', exact: true }).click();
  await page.getByText('Native same Working data', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).waitFor();
  assert.equal((await page.request.get(origin + '/api/notes')).status(), 401);
  await page.getByLabel('Email', { exact: true }).fill('native@app.test');
  await page.getByLabel('Password', { exact: true }).fill('native-password-123');
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await page.getByText('Native same Working data', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Native same Working data', { exact: true }).waitFor();
  console.log('native signup/login/session/protected Notes; host-only local cookie accepted');
} finally {
  await context.close();
  fs.rmSync(run + '/profile', { recursive: true, force: true });
}
`;
    await sandbox.writeFile(
      `${run}/verify.mjs`,
      new TextEncoder().encode(script),
      deadline.deadlineMs,
    );
    const result = await runCommand(sandbox, ["node", `${run}/verify.mjs`], {
      deadline,
      timeoutMs: deadline.remainingMs(60_000),
      maxOutputBytes: 8192,
    });
    expectCompletedCommandResult(result);
    expect(result.stdout).toContain(
      "native signup/login/session/protected Notes",
    );
    const proxyHeaders = {
      "x-forwarded-host": "app.test",
      "x-forwarded-proto": "https",
      Origin: preview,
      "Content-Type": "application/json",
    };
    const login = await sandbox.fetch(
      new Request("http://localhost:5173/api/auth/sign-in/email", {
        method: "POST",
        headers: proxyHeaders,
        body: JSON.stringify({
          email: "native@app.test",
          password: "native-password-123",
        }),
      }),
    );
    expect(login.status).toBe(200);
    const cookieHeader = login.headers.get("Set-Cookie") ?? "";
    expect(cookieHeader).toMatch(/^__Secure-vibeeasy-app.session_token=/);
    expect(cookieHeader).toContain("Secure");
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).not.toMatch(/Domain=/i);
    const notes = await sandbox.fetch(
      new Request("http://localhost:5173/api/notes", {
        headers: { ...proxyHeaders, Cookie: cookieHeader.split(";")[0] ?? "" },
      }),
    );
    expect(notes.status).toBe(200);
    expect(await notes.json()).toMatchObject({
      notes: [{ text: "Native same Working data" }],
    });
    expect((await sandbox.inspectRole("dev"))?.id).toBe(roleBefore?.id);
    const cleanup = await runCommand(
      sandbox,
      [
        "node",
        "-e",
        `require('node:fs').rmSync(${JSON.stringify(run)}, {recursive:true});`,
      ],
      {
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(cleanup);
    const clean = await runCommand(
      sandbox,
      ["git", "status", "--porcelain", "--untracked-files=all"],
      {
        cwd: PROJECT_DIR,
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(clean);
    expect(clean.stdout).toBe("");
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}, 180_000);
