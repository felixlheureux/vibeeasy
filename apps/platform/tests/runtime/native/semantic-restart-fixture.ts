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
import { projectPrivateError } from "../../../src/errors.js";
import { createMcpToolRunner } from "../../../src/mcp/runner.js";
import { Telemetry } from "../../../src/observability.js";
import { CloudflareCodeIntelligenceRuntime } from "../../../src/sandbox/code-intelligence.js";
import {
  type CommandInput,
  executionEnvironment,
} from "../../../src/sandbox/native-io.js";
import { expectCompletedNativeCommand } from "../native-command-result.js";

import { fixtureCommand } from "./privileged-fixture.js";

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
export async function assertSemanticRestart(
  stub: Stub,
  id: string,
  proveFailures = false,
  // Project admission wrappers are valid for app calls; privileged fixture
  // inspection must use the original Durable Object stub.
  privilegedStub: Stub = stub,
) {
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
  await write(".gitignore", "node_modules/\n");
  await command(stub, ["git", "init"]);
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
  const start = async (ready = true) => {
    const generation = crypto.randomUUID();
    const role = await stub.startRole(
      "semantic",
      input([
        "node",
        "/opt/vibeeasy-code-intelligence/outline-server.mts",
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
      .toMatchObject({
        generation,
        ready,
        ...(ready ? { source: "workspace" } : {}),
      });
    return role;
  };
  const semanticRequest = async (route: string, body: object) => {
    const result = await command(
      stub,
      [
        "curl",
        "--silent",
        "--max-time",
        "10",
        "-H",
        "content-type: application/json",
        "--data",
        JSON.stringify(body),
        `http://localhost:5174/${route}`,
      ],
      15000,
    );
    expectCompletedNativeCommand(result);
    return JSON.parse(result.stdout);
  };
  const first = await start();
  expect(
    await semanticRequest("outline", {
      path: "index.ts",
      source_generation: 0,
    }),
  ).toMatchObject({
    symbols: [expect.objectContaining({ name: "first" })],
  });
  await write("index.ts", "export const second = 2;\n");
  expect(
    await semanticRequest("outline", {
      path: "index.ts",
      source_generation: 1,
    }),
  ).toMatchObject({
    symbols: [expect.objectContaining({ name: "second" })],
  });
  for (const route of ["definition", "references"])
    expect(
      await semanticRequest(route, {
        path: "index.ts",
        line: 1,
        character: 14,
        source_generation: 1,
      }),
    ).toMatchObject({
      locations: [expect.objectContaining({ path: "index.ts" })],
    });
  const diagnosticResult = await semanticRequest("diagnostics", {
    scope: "workspace",
    source_generation: 1,
    limit: MAX_CODE_DIAGNOSTICS,
  });
  expect(diagnosticResult).toMatchObject({ diagnostics: expect.any(Array) });
  expect(diagnosticResult.scanned_files).toBeGreaterThan(0);
  // Simulate an application-side exit without retiring the role metadata.
  expect(
    (await fixtureCommand(privilegedStub, ["kill", "-TERM", String(first.pid)]))
      .exit_code,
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
  if (!proveFailures) return;
  // Negative requests use the actual pinned language server. Only this owned
  // container's sidecar method is changed; no production hook or fake LS.
  await stub.stopRole("semantic", Date.now() + 10000, next?.id);
  const script = "/opt/vibeeasy-code-intelligence/outline-server.mts";
  await fixtureCommand(privilegedStub, [
    "node",
    "-e",
    `const fs=require('node:fs'); const p=${JSON.stringify(script)}; const text=fs.readFileSync(p,'utf8'); fs.writeFileSync(p+'.fixture-original',text); fs.writeFileSync(p,text.replace('"textDocument/documentSymbol"','"vibeeasyFixtureUnsupportedMethod"'));`,
  ]);
  await start();
  const error = await semantic
    .outline(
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
      3,
    )
    .catch((error) => error);
  expect(error.code).toBe("workspace.unavailable");
  const evidence = JSON.stringify(projectPrivateError(error).evidence);
  expect(evidence).toContain("-32601");
  expect(evidence).toContain("semantic.sidecar.lsp.response");
  expect(evidence).toContain("outline-server.mts");
  const events: Record<string, unknown>[] = [];
  const sink = {
    log: (e: Record<string, unknown>) => events.push(e),
    warn: (e: Record<string, unknown>) => events.push(e),
    error: (e: Record<string, unknown>) => events.push(e),
  };
  const telemetry = new Telemetry(
    {
      service: "platform",
      environment: "test",
      release: "468-native",
      trace_id: crypto.randomUUID(),
    },
    {},
    sink,
  );
  const run = createMcpToolRunner(new Set(["workspace:read"]), telemetry);
  const tool = await run("workspace:read", async () => {
    throw error;
  });
  telemetry.capture(error);
  expect(tool).toMatchObject({ isError: true });
  expect(JSON.stringify(tool)).toContain(
    "does not support the semantic request method",
  );
  expect(events.filter((e) => e.event === "platform.error")).toHaveLength(1);
  expect(JSON.stringify(events)).toContain("-32601");
  // A real child exit must not replace its first RPC failure in later health.
  await expect
    .poll(async () => {
      const response = await stub.fetchSemantic(
        new Request("http://localhost:5174/health"),
      );
      return response.json();
    })
    .toMatchObject({
      ready: false,
      failure: { nodes: [expect.objectContaining({ rpc_code: -32601 })] },
    });
  await stub.stopRole("semantic", Date.now() + 10000);
  // Real stdio frames from a malformed and then a truncated child must settle
  // the initialization request; neither may leave health waiting for its timer.
  const protocolFixture =
    "/opt/vibeeasy-code-intelligence/protocol-fixture.mjs";
  await fixtureCommand(privilegedStub, [
    "node",
    "-e",
    `const fs=require('node:fs'); const p=${JSON.stringify(script)}; fs.renameSync(p+'.fixture-original',p); const text=fs.readFileSync(p,'utf8'); fs.writeFileSync(p+'.fixture-original',text); fs.writeFileSync(p,text.replace('/opt/vibeeasy-code-intelligence/node_modules/typescript-language-server/lib/cli.mjs',${JSON.stringify(protocolFixture)})); fs.writeFileSync(${JSON.stringify(protocolFixture)},${JSON.stringify("process.stdout.write('Content-Length: nope\\r\\n\\r\\n'); setInterval(() => {}, 1000);")});`,
  ]);
  await start(false);
  const malformed = await stub.fetchSemantic(
    new Request("http://localhost:5174/health"),
  );
  expect(await malformed.json()).toMatchObject({
    ready: false,
    failure: {
      phase: "lsp.frame",
      nodes: [
        expect.objectContaining({ reason: "language_server_frame_invalid" }),
      ],
    },
  });
  await stub.stopRole("semantic", Date.now() + 10000);
  for (const output of [
    "process.stdout.write('Content-Length: 8388608\\r\\n\\r\\n'); setInterval(() => {}, 1000);",
    "process.stdout.write('X: ' + 'x'.repeat(8192)); setInterval(() => {}, 1000);",
  ]) {
    await fixtureCommand(privilegedStub, [
      "node",
      "-e",
      `require('node:fs').writeFileSync(${JSON.stringify(protocolFixture)},${JSON.stringify(output)});`,
    ]);
    await start(false);
    const rejected = await stub.fetchSemantic(
      new Request("http://localhost:5174/health"),
    );
    expect(await rejected.json()).toMatchObject({
      ready: false,
      failure: {
        phase: "lsp.frame",
        nodes: [
          expect.objectContaining({
            reason: output.includes("8388608")
              ? "language_server_frame_invalid"
              : "language_server_output_limit",
          }),
        ],
      },
    });
    await stub.stopRole("semantic", Date.now() + 10000);
  }
  await fixtureCommand(privilegedStub, [
    "node",
    "-e",
    `require('node:fs').writeFileSync(${JSON.stringify(protocolFixture)},${JSON.stringify("process.stdout.write('Content-Length: 100\\r\\n\\r\\n{', () => process.exit(0));")});`,
  ]);
  await start(false);
  const truncated = await stub.fetchSemantic(
    new Request("http://localhost:5174/health"),
  );
  expect(await truncated.json()).toMatchObject({
    ready: false,
    failure: {
      phase: "lsp.frame",
      nodes: [
        expect.objectContaining({ reason: "language_server_frame_invalid" }),
      ],
    },
  });
  await stub.stopRole("semantic", Date.now() + 10000);
  await fixtureCommand(privilegedStub, [
    "node",
    "-e",
    `const fs=require('node:fs'); const p=${JSON.stringify(script)}; fs.renameSync(p+'.fixture-original',p); fs.unlinkSync(${JSON.stringify(protocolFixture)}); fs.renameSync('/workspace/project/node_modules/typescript','/workspace/project/node_modules/typescript.fixture-original');`,
  ]);
  await start(false);
  const health = await stub.fetchSemantic(
    new Request("http://localhost:5174/health"),
  );
  expect(await health.json()).toMatchObject({
    ready: false,
    failure: {
      phase: "startup",
      nodes: [expect.objectContaining({ native_code: "ENOENT" })],
    },
  });
  const startup = await semantic
    .outline(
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
      4,
    )
    .catch((error) => error);
  expect(startup.code).toBe("workspace.outcome_unknown");
  expect(JSON.stringify(projectPrivateError(startup).evidence)).toContain(
    "ENOENT",
  );
  expect(JSON.stringify(projectPrivateError(startup).evidence)).toContain(
    "semantic.sidecar.startup",
  );
  await command(stub, [
    "node",
    "-e",
    "require('node:fs').renameSync('/workspace/project/node_modules/typescript.fixture-original','/workspace/project/node_modules/typescript')",
  ]);
}
