import { env } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  WEBSITE_INITIAL_SHA,
  WEBSITE_SOURCE_REF,
  WEBSITE_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  getDevServerStartupEvidence,
  runCommand,
} from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

it("starts exact immutable Website offline through the managed Astro role without D1", async () => {
  const id = newUuidV7();
  const sandbox = await leasedNativeSandbox(id);
  const deadline = new OperationDeadline(180_000);
  try {
    const manager = new WorkspaceManager();
    const source = {
      branch: "vibeeasy/dev",
      databaseEnabled: false,
      accountsEnabled: false,
      template: {
        versionId: WEBSITE_VERSION_ID,
        sourceRef: WEBSITE_SOURCE_REF,
        bootstrapAllowed: true,
        continuityBootstrapAllowed: true,
      },
    };
    let result: Awaited<ReturnType<typeof manager.ensure>>;
    try {
      result = await manager.ensure(sandbox, source, {
        deadline,
        startDevelopmentProcess: true,
      });
    } catch (error) {
      // This fixture is exact public starter source with no customer/auth inputs.
      // The existing startup owner bounds its output; preserve its first failure.
      if (error instanceof Error) {
        const evidence = getDevServerStartupEvidence(error);
        if (evidence)
          throw new Error(`Website startup: ${JSON.stringify(evidence)}`, {
            cause: error,
          });
      }
      throw error;
    }
    expect(result.status).toBe("ready");
    expect(result.head_sha).toBe(WEBSITE_INITIAL_SHA);
    const localChecks = await runCommand(
      sandbox,
      [
        "node",
        "--input-type=module",
        "-e",
        `import assert from 'node:assert/strict'; const origin=${JSON.stringify(LOCAL_APP_ORIGIN)}; const health=await fetch(origin+'/health'); assert.equal(health.status,200); assert.deepEqual(await health.json(),{status:'ok'}); for(const path of ['/', '/about/', '/contact/']) { const page=await fetch(origin+path); assert.equal(page.status,200); const html=await page.text(); assert.ok(html.includes('lang="en"')); assert.ok(html.includes('content="noindex, nofollow"')); assert.ok(!html.includes('rel="canonical"')); } console.log('Local application checks accepted');`,
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(localChecks);
    expect(localChecks.stdout).toContain("Local application checks accepted");
    const d1Files = await runCommand(
      sandbox,
      [
        "sh",
        "-c",
        'if test -d "$1"; then find "$1" -type f -name "*.sqlite*" ! -name "metadata.sqlite" ! -name "metadata.sqlite-wal" ! -name "metadata.sqlite-shm" -print -quit; fi',
        "fixture",
        "/workspace/.vibeeasy/d1/v3/d1",
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(10_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(d1Files);
    expect(d1Files.stdout.trim()).toBe("");
    const installed = await runCommand(
      sandbox,
      [
        "pnpm",
        "install",
        "--offline",
        "--frozen-lockfile",
        "--store-dir",
        "/pnpm/store",
      ],
      {
        cwd: "/workspace/project",
        deadline,
        timeoutMs: deadline.remainingMs(90_000),
        maxOutputBytes: 8192,
      },
    );
    expectCompletedCommandResult(installed);
  } finally {
    await env.PROJECT_SANDBOX.getByName(id).destroyCompute({
      purpose: "owned_test_reset",
      correlationId: crypto.randomUUID(),
    });
  }
}, 180_000);
