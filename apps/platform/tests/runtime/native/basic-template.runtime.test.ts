import { env } from "cloudflare:workers";
import { newUuidV7 } from "@vibeeasy/contracts";
import { expect, it } from "vitest";
import {
  BASIC_INITIAL_SHA,
  BASIC_SOURCE_REF,
  BASIC_VERSION_ID,
} from "../../../src/projects/templates/registry.js";
import { OperationDeadline } from "../../../src/sandbox/deadlines.js";
import {
  getDevServerStartupEvidence,
  runCommand,
} from "../../../src/sandbox/processes.js";
import { WorkspaceManager } from "../../../src/sandbox/workspace.js";
import { expectCompletedCommandResult } from "../native-command-result.js";
import { leasedNativeSandbox } from "./lease-fixture.js";

it("starts exact immutable Basic offline through the managed Vite role without D1", async () => {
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
        versionId: BASIC_VERSION_ID,
        sourceRef: BASIC_SOURCE_REF,
        bootstrapAllowed: true,
        continuityBootstrapAllowed: true,
      },
    };
    let result: Awaited<ReturnType<typeof manager.ensure>>;
    try {
      result = await manager.ensure(sandbox, source, { deadline });
    } catch (error) {
      // This fixture is exact public starter source with no customer/auth inputs.
      // The existing startup owner bounds its output; preserve its first failure.
      if (error instanceof Error) {
        const evidence = getDevServerStartupEvidence(error);
        if (evidence)
          throw new Error(`Basic startup: ${JSON.stringify(evidence)}`, {
            cause: error,
          });
      }
      throw error;
    }
    expect(result.status).toBe("ready");
    expect(result.head_sha).toBe(BASIC_INITIAL_SHA);
    const response = await sandbox.fetch(
      new Request("http://localhost:5173/health"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    const converted = await sandbox.fetch(
      new Request("http://localhost:5173/api/convert?value=100&from=celsius"),
    );
    expect(await converted.json()).toEqual({ value: 212, unit: "fahrenheit" });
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
