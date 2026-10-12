import type { env } from "cloudflare:workers";
import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  MAX_CODE_DIAGNOSTIC_FILES,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_CODE_DIAGNOSTICS,
  MAX_CODE_LOCATIONS,
  MAX_FILE_BYTES,
  MAX_OUTLINE_NAME_LENGTH,
  MAX_OUTLINE_SYMBOLS,
} from "@vibeeasy/contracts";
import { expect, inject } from "vitest";
import { CloudflareCodeIntelligenceRuntime } from "../../../src/sandbox/code-intelligence.js";
import {
  type CommandInput,
  executionEnvironment,
} from "../../../src/sandbox/native-io.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";

type Stub = ReturnType<typeof env.PROJECT_SANDBOX.getByName>;
const encoder = new TextEncoder();
function input(argv: [string, ...string[]]): CommandInput {
  return {
    argv,
    cwd: "/workspace/project",
    env: executionEnvironment(),
    deadlineMs: Date.now() + 10000,
    maxOutputBytes: 4096,
  };
}
async function command(
  stub: Stub,
  argv: [string, ...string[]],
  timeout = 10000,
) {
  const result = await stub.runCommand({
    ...input(argv),
    deadlineMs: Date.now() + timeout,
  });
  expectCompletedNativeCommand(result);
  return result;
}
export async function assertSemanticRestart(stub: Stub, id: string) {
  const write = async (path: string, text: string) =>
    stub.writeSource(
      `/workspace/project/${path}`,
      encoder.encode(text),
      Date.now() + 10000,
    );
  // Use the canonical lock/policy receipt prefetched into this image.
  // A synthetic one-package lock has no offline pnpm 12 policy metadata.
  for (const [name, content] of Object.entries(
    inject("dependencyFiles") as Record<string, string>,
  ))
    await write(name, content);
  await write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: { target: "ES2022", strict: true },
      include: ["*.ts"],
    }),
  );
  await write("index.ts", "export const first = 1;\n");
  const install = await command(
    stub,
    [
      "pnpm",
      "install",
      "--offline",
      "--frozen-lockfile",
      "--ignore-scripts",
      "--store-dir",
      "/pnpm/store",
    ],
    20000,
  );
  expectCompletedNativeCommand(install);
  const workspaceTypeScript = await command(stub, [
    "node",
    "-p",
    "require('./node_modules/typescript/package.json').version",
  ]);
  expectCompletedNativeCommand(workspaceTypeScript);
  expect(workspaceTypeScript.stdout.trim()).toBe("5.9.3");
  const settings = [
    5174,
    DEFAULT_RUNTIME_CONFIG.workspace.semanticReadyTimeoutMs,
    MAX_OUTLINE_SYMBOLS,
    MAX_OUTLINE_NAME_LENGTH,
    MAX_FILE_BYTES,
    MAX_CODE_LOCATIONS,
    MAX_CODE_DIAGNOSTICS,
    MAX_CODE_DIAGNOSTIC_MESSAGE,
    MAX_CODE_DIAGNOSTIC_FILES,
    DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineDepth,
    DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineTextBytes,
    DEFAULT_QUOTA_POLICY.observation.maxCodeDiagnosticTextBytes,
  ].map(String);
  const start = async () => {
    const generation = crypto.randomUUID();
    const role = await stub.startRole(
      "semantic",
      input([
        "node",
        "/opt/vibeeasy-code-intelligence/outline-server.mjs",
        generation,
        ...settings,
      ]),
    );
    await expect
      .poll(
        async () => {
          const health = await command(stub, [
            "curl",
            "--silent",
            "--max-time",
            "1",
            "http://localhost:5174/health",
          ]);
          return health.exit_code === 0 &&
            health.execution_outcome === "completed" &&
            !health.timed_out &&
            !health.truncated
            ? JSON.parse(health.stdout)
            : null;
        },
        { timeout: 15000, interval: 100 },
      )
      .toMatchObject({ generation, ready: true, source: "workspace" });
    return role;
  };
  const query = async (source_generation: number) => {
    const result = await command(
      stub,
      [
        "curl",
        "--silent",
        "--fail",
        "--max-time",
        "10",
        "-H",
        "content-type: application/json",
        "--data",
        JSON.stringify({ path: "index.ts", source_generation }),
        "http://localhost:5174/outline",
      ],
      15000,
    );
    expectCompletedNativeCommand(result);
    return JSON.parse(result.stdout);
  };
  const first = await start();
  expect(await query(0)).toMatchObject({
    symbols: [expect.objectContaining({ name: "first" })],
  });
  await write("index.ts", "export const second = 2;\n");
  expect(await query(1)).toMatchObject({
    symbols: [expect.objectContaining({ name: "second" })],
  });
  // Simulate an application-side exit without retiring the role metadata.
  expect(
    (await command(stub, ["kill", "-TERM", String(first.pid)])).exit_code,
  ).toBe(0);
  await expect
    .poll(async () => (await stub.inspectRole("semantic"))?.state)
    .toBe("exited");
  // The initialized checkout is real; only Git/source preparation is out
  // of scope here. The next actual semantic adapter request owns restart.
  const semantic = new CloudflareCodeIntelligenceRuntime(
    {} as never,
    () => stub as never,
    { prepare: async () => {} } as never,
  );
  expect(
    await semantic.outline(
      id,
      {
        template: {
          versionId: "fixture-version",
          sourceRef: "fixture-source",
          bootstrapAllowed: true,
          continuityBootstrapAllowed: true,
        },
        branch: "vibeeasy/dev",
        databaseEnabled: true,
        accountsEnabled: false,
      },
      "index.ts",
      2,
    ),
  ).toMatchObject({
    symbols: [expect.objectContaining({ name: "second" })],
  });
  const next = await stub.inspectRole("semantic");
  expect(next?.id).not.toBe(first.id);
  expect(next?.state).toBe("running");
  expect(next?.generation).toBe(first.generation);
  expect((await command(stub, ["cat", "index.ts"])).stdout).toBe(
    "export const second = 2;\n",
  );
}
