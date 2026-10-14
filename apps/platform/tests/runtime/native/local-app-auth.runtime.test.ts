import { env } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import {
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import type { Env } from "../../../src/env.js";
import { deriveGeneratedAppAuthSecret } from "../../../src/projects/generated-app-auth-secret.js";
import {
  APP_INITIAL_SHA,
  APP_SOURCE_REF,
  APP_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import { CloudflareWorkspaceRuntime } from "../../../src/sandbox/ide-runtime.js";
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

it("replaces a prior-origin role and authenticates native Chromium at the fixed local origin without preview coordinates", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const deadline = new OperationDeadline(180_000);
  const run = `${VERIFICATION_DIR}/${id}`;
  const root = "native-fixture-only-root-secret-at-least-32-bytes";
  try {
    // Preview coordinates remain required by the current Worker config until
    // Task 511 removes them. Omit them here to prove runtime independence.
    const localEnv = { ...env, VIBEEASY_APP_AUTH_ROOT_SECRET: root };
    Reflect.deleteProperty(localEnv, "PREVIEW_BASE_HOST");
    Reflect.deleteProperty(localEnv, "PREVIEW_HOST_PREFIX");
    const runtime = new CloudflareWorkspaceRuntime(
      localEnv as Env,
      () => sandbox,
    );
    let ready: Awaited<ReturnType<CloudflareWorkspaceRuntime["ensure"]>>;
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
        origin: "https://prior-preview.test",
        secret: await deriveGeneratedAppAuthSecret(
          root,
          parseProjectId(formatProjectId(id)),
          "working",
        ),
        identity: "a".repeat(64),
      };
      const prepared = await runtime.ensure(id, source);
      expect(prepared.dev_process_id).toBeNull();
      const prior = await new WorkspaceManager().ensure(sandbox, source, {
        deadline,
        startDevelopmentProcess: true,
        auth,
      });
      ready = await runtime.ensure(id, source, true);
      expect(ready.dev_process_id).not.toBe(prior.dev_process_id);
      const reused = await runtime.ensure(id, source, true);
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
  for (const headers of [
    { Origin: 'https://foreign.test' },
    { Host: 'foreign.test' },
    { Forwarded: 'host=foreign.test;proto=https' },
    { 'x-forwarded-host': 'foreign.test' },
    { 'x-forwarded-proto': 'https' },
  ]) {
    const rejected = await page.request.get(origin + '/api/auth/get-session', { headers });
    assert.equal(rejected.status(), 403);
    assert.equal(rejected.headers()['set-cookie'], undefined);
  }
  const callback = await page.request.post(origin + '/api/auth/sign-in/email', {
    headers: { Origin: origin },
    data: { email: 'native@app.test', password: 'native-password-123', callbackURL: 'https://foreign.test' },
  });
  assert.equal(callback.status(), 403);
  assert.equal(callback.headers()['set-cookie'], undefined);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).waitFor();
  assert.equal((await page.request.get(origin + '/api/notes')).status(), 401);
  console.log('native signup/login/session/protected Notes; fixed local cookie and origin rejection accepted');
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
