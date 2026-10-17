import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import {
  formatExecutionId,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_CODE_DIAGNOSTICS,
  MAX_CODE_LOCATIONS,
  MAX_MCP_MODEL_TEXT_BYTES,
  MAX_OUTLINE_SYMBOLS,
} from "@vibeeasy/contracts";

const observedExecutionId = formatExecutionId(
  "019b0000-0000-7000-8000-000000000001",
  "019b0000-0000-7000-8000-000000000000",
);
const executionFields = {
  execution_id: observedExecutionId,
  status: "terminal" as const,
  command_status: "exited",
  activity: "settled" as const,
  stdout_cursor: 0,
  stderr_cursor: 0,
  output_failure: false,
};

import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FIXTURE_CREATION_CATALOG } from "../../../../evals/ax/fixtures.js";
import { registerDeploymentsMcpTools } from "../deployments/mcp.js";
import { VibeEasyError } from "../errors.js";
import { registerIdeMcpTools } from "../ide/mcp.js";
import { Telemetry } from "../observability.js";
import { registerProjectsMcpTools } from "../projects/mcp.js";
import { deriveToolAnnotations, registerVibeEasyTool } from "./registry.js";
import { createMcpToolRunner, type McpToolRunner } from "./runner.js";

function workspaceStatusFixture(
  status: "ready" | "cold",
  developmentProcess: "running" | "not_running" | "unknown" = "not_running",
) {
  return {
    workspace: { status },
    development_process: { status: developmentProcess },
    semantic_process: { status: "not_running" },
    compute: { status: status === "ready" ? "available" : "cold" },
    source: { status },
    command: { status: "idle" },
    observed_at: 123,
  };
}

interface RegisteredTool {
  config: {
    description?: string;
    inputSchema?: unknown;
    outputSchema?: unknown;
    annotations?: {
      readOnlyHint?: boolean;
      destructiveHint?: boolean;
      idempotentHint?: boolean;
      openWorldHint?: boolean;
    };
  };
  handler: (input: never) => Promise<unknown>;
}

function fakeServer() {
  const tools = new Map<string, RegisteredTool>();
  const server = {
    registerTool(
      name: string,
      config: RegisteredTool["config"],
      handler: RegisteredTool["handler"],
    ) {
      tools.set(name, { config, handler });
    },
  };
  return { server: server as never, tools };
}

function passthroughRunner(calls: string[]): McpToolRunner {
  return async (scope, action, options) => {
    calls.push(scope);
    const value = await action();
    const structuredContent =
      typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : { value };
    const text = options?.summary
      ? options.summary(value)
      : "Operation completed";
    return {
      content: [{ type: "text", text }],
      structuredContent,
    };
  };
}

// Explicit presentation audit, checked against live SDK discovery below. A new
// registration must choose a disposition and prove its continuation values.
const observationProjectId = "prj_01m39z16jyecrtbqaa3803s7gj";
const observationDeploymentId = "dep_01m39z16jyecrtbqaa3803s7gj";
const observationDeployment = {
  id: observationDeploymentId,
  object: "deployment" as const,
  project_id: observationProjectId,
  status: "queued" as const,
  current: false,
  desired: true,
  created_at: "2026-10-05T12:00:00.000Z",
  started_at: null,
  finished_at: null,
  cancel_requested_at: null,
  error: null,
  steps: (
    ["build", "database", "migrate", "publish", "health", "activate"] as const
  ).map((key) => ({
    key,
    status: "pending" as const,
    started_at: null,
    finished_at: null,
    error: null,
  })),
};
const presentation = {
  "projects.create": {
    category: "identity",
    fields: ["id", "database_enabled"],
    values: [
      "prj_1",
      "Creation does not establish Working or Live readiness",
      "workspace.read",
      "No runtime or release started",
    ],
  },
  "projects.catalog": {
    category: "collection",
    fields: ["templates"],
    values: [
      "key: app",
      "key: basic",
      "key: website",
      "key: game",
      "best_for:",
      "required: true",
      "public_signup_default: open",
      "Multiplayer",
      "rechecks",
      "never purchase",
    ],
  },
  "production.inspect": {
    category: "status",
    fields: ["current", "desired", "latest", "production_url"],
    values: [
      "current: none",
      observationDeploymentId,
      "queued",
      "build=pending",
    ],
  },
  "deployments.retry": {
    category: "status",
    fields: ["status", "steps", "error"],
    values: [observationDeploymentId, "queued", "build=pending"],
  },
  "deployments.cancel": {
    category: "status",
    fields: ["status", "steps", "error"],
    values: [observationDeploymentId, "queued", "build=pending"],
  },
  "deployments.inspect": {
    category: "status",
    fields: ["status", "steps", "error"],
    values: [observationDeploymentId, "queued", "build=pending"],
  },
  "deployments.list": {
    category: "collection",
    fields: ["deployments", "next_cursor"],
    values: [observationDeploymentId, "next_cursor: none"],
  },
  "projects.list": {
    category: "collection",
    fields: ["projects", "next_cursor"],
    values: ["Project 1", "prj_1", "More results available", "next_cursor"],
  },
  "projects.search": {
    category: "collection",
    fields: ["projects", "next_cursor"],
    values: ["Project 1", "prj_1", "next_cursor"],
  },
  "projects.inspect": {
    category: "identity",
    fields: ["id", "name"],
    values: ["Project 1", "prj_1"],
  },
  "projects.database.enable": {
    category: "identity",
    fields: ["id", "database_enabled"],
    values: [
      "prj_1",
      "database_enabled: true",
      "workspace tools",
      "no Live DB created",
      "No source files were changed",
      "If this Project contains docs/database.md, read it before",
    ],
  },
  "projects.rename": {
    category: "identity",
    fields: ["id", "name"],
    values: ["Project 1", "prj_1"],
  },
  "workspace.status": {
    category: "status",
    fields: ["workspace"],
    values: ["cold"],
  },
  "workspace.ensure": {
    category: "status",
    fields: ["workspace"],
    values: ["ready", "View Working in the dashboard", "production.inspect"],
  },
  "workspace.read_image": {
    category: "image",
    fields: ["path", "mime_type", "width", "height"],
    values: ["run/result.png", "1280×720", "image/png"],
  },
  "workspace.read": {
    category: "source",
    fields: ["content", "start_line", "truncated"],
    values: ["src/a.ts", "hello", "lines 1-1", "truncated: false"],
  },
  "workspace.list": {
    category: "collection",
    fields: ["files", "truncated"],
    values: ["src/a.ts", "file:", "truncated: false"],
  },
  "workspace.exec": {
    category: "streams",
    fields: ["execution_outcome", "stdout", "stderr"],
    values: [
      "completed",
      "exit_code: 0",
      "build passed",
      "build warning",
      "command passed",
      "truncated: false",
    ],
  },
  "workspace.execution.inspect": {
    category: "streams",
    fields: ["execution_id", "status", "stdout", "stderr"],
    values: [observedExecutionId, "command passed", "build passed"],
  },
  "workspace.execution.cancel": {
    category: "status",
    fields: ["execution_id", "status"],
    values: [observedExecutionId, "terminal"],
  },
  "workspace.logs": {
    category: "streams",
    fields: ["status", "stdout", "stderr"],
    values: ["stopped", "dev output", "dev warning", "truncated: false"],
  },
  "workspace.processes": {
    category: "collection",
    fields: ["processes"],
    values: ["stopped", "running", "pnpm", "dev", "/workspace/project"],
  },
  "workspace.write": {
    category: "mutation",
    fields: ["path", "written"],
    values: ["Wrote", "src/a.ts"],
  },
  "workspace.edit": {
    category: "mutation",
    fields: ["path", "replacements", "changed"],
    values: ["src/a.ts", "1 replacement", "changed: true"],
  },
  "workspace.checkpoint": {
    category: "mutation",
    fields: ["checkpointed", "deployment"],
    values: [
      "Saved development checkpoint",
      "deployments.inspect",
      "not live production",
      "dep_01m39z16jyecrtbqaa3803s7gj",
      "queued",
      "pending",
    ],
  },
  "code.outline": {
    category: "symbols",
    fields: ["path", "symbols", "truncated"],
    values: [
      "src/a.ts",
      'name: "save"',
      "kind: function",
      'container: "Editor"',
      "2:3-4:5",
      "truncated: false",
    ],
  },
  "code.definition": {
    category: "locations",
    fields: ["locations", "external_omitted", "truncated"],
    values: [
      "src/definition.ts",
      "2:3-4:5",
      "external_omitted: 2",
      "truncated: false",
    ],
  },
  "code.references": {
    category: "locations",
    fields: ["locations", "external_omitted", "truncated"],
    values: [
      "src/reference.ts",
      "2:3-4:5",
      "external_omitted: 1",
      "truncated: false",
    ],
  },
  "code.diagnostics": {
    category: "diagnostics",
    fields: ["diagnostics", "source_generation", "scanned_files", "truncated"],
    values: [
      "src/a.ts",
      "2:3-4:5",
      "error",
      "2322",
      "Type mismatch",
      "source_generation: 1",
      "scanned_files: 1",
      "scope: changed",
      "truncated: false",
    ],
  },
} satisfies Record<
  string,
  { category: string; fields: string[]; values: string[] }
>;

describe("MCP domain adapters", () => {
  it("routes bounded diagnostics as a read and returns generation/truncation metadata", async () => {
    const { server, tools } = fakeServer();
    const scopes: string[] = [];
    const actor = { userId: "user-1" };
    const diagnostics = vi.fn().mockResolvedValue({
      scope: "changed",
      source_generation: 7,
      diagnostics: [],
      scanned_files: 100,
      truncated: true,
    });
    registerIdeMcpTools(
      server,
      { diagnostics } as never,
      actor,
      passthroughRunner(scopes),
    );
    const tool = tools.get("code.diagnostics");
    expect(tool?.config.annotations?.readOnlyHint).toBe(true);
    expect(tool?.config.outputSchema).toBeDefined();
    const result = await tool?.handler({
      project_id: "prj_1",
      scope: "changed",
      limit: 25,
    } as never);
    expect(diagnostics).toHaveBeenCalledWith(actor, "prj_1", "changed", 25);
    expect(scopes).toEqual(["workspace:read"]);
    expect(result).toMatchObject({
      structuredContent: { source_generation: 7, truncated: true },
    });
  });

  it("routes code.outline through the IDE service with read scope and bounded output schema", async () => {
    const { server, tools } = fakeServer();
    const scopes: string[] = [];
    const actor = { userId: "user-1" };
    const outline = vi.fn().mockResolvedValue({
      path: "src/App.tsx",
      symbols: [],
      truncated: false,
    });
    registerIdeMcpTools(
      server,
      { outline } as never,
      actor,
      passthroughRunner(scopes),
    );
    const tool = tools.get("code.outline");
    expect(tool?.config.outputSchema).toBeDefined();
    const result = await tool?.handler({
      project_id: "prj_1",
      path: "src/App.tsx",
    } as never);
    expect(outline).toHaveBeenCalledWith(actor, "prj_1", "src/App.tsx");
    expect(scopes).toEqual(["workspace:read"]);
    expect(result).toMatchObject({
      structuredContent: { path: "src/App.tsx", truncated: false },
    });
  });

  it.each(["modern", "legacy"] as const)(
    "exposes and minimally calls the complete surface through %s SDK HTTP",
    async (mode) => {
      const sampleProject = {
        database_enabled: true,
        development_state: "unknown" as const,
        id: "prj_1",
        object: "project" as const,
        name: "Project 1",
        slug: "project-1",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        last_activity_at: "2026-01-01T00:00:00.000Z",
      };
      const projects = {
        creationCatalog: vi.fn().mockResolvedValue(FIXTURE_CREATION_CATALOG),
        list: vi.fn().mockResolvedValue({
          projects: [sampleProject],
          has_more: false,
          next_cursor: null,
        }),
        search: vi.fn().mockResolvedValue({
          projects: [sampleProject],
          has_more: false,
          next_cursor: null,
        }),
        get: vi.fn().mockResolvedValue(sampleProject),
        create: vi.fn().mockResolvedValue(sampleProject),
        rename: vi.fn().mockResolvedValue(sampleProject),

        enableDatabase: vi.fn().mockResolvedValue(sampleProject),
      };
      const ide = {
        readImage: vi.fn().mockResolvedValue({
          path: "run/result.png",
          mime_type: "image/png",
          width: 1280,
          height: 720,
          bytes: new Uint8Array([1, 2, 3]),
        }),
        state: vi.fn().mockResolvedValue(workspaceStatusFixture("cold")),
        ensure: vi.fn().mockResolvedValue({
          workspace: { status: "ready" },
          development_process: { status: "not_running" },
          preview_url: "https://preview.example/",
        }),
        listFiles: vi.fn().mockResolvedValue({
          files: [{ path: "src/a.ts", is_dir: false, size: 5 }],
          truncated: false,
        }),
        writeFile: vi.fn().mockResolvedValue(undefined),
        editFile: vi.fn().mockResolvedValue({
          path: "src/a.ts",
          replacements: 1,
          changed: true,
        }),
        exec: vi.fn().mockResolvedValue({
          ...executionFields,
          exit_code: 0,
          stdout: "build passed",
          stderr: "build warning",
          truncated: false,
          execution_outcome: "completed",
        }),
        inspectExecution: vi.fn().mockResolvedValue({
          ...executionFields,
          exit_code: 0,
          stdout: "build passed",
          stderr: "",
          truncated: false,
          execution_outcome: "completed",
        }),
        cancelExecution: vi.fn().mockResolvedValue({
          ...executionFields,
          exit_code: 0,
          stdout: "",
          stderr: "",
          truncated: false,
          execution_outcome: "completed",
        }),
        logs: vi.fn().mockResolvedValue({
          stdout: "dev output",
          stderr: "dev warning",
          truncated: false,
          status: "stopped",
        }),
        processes: vi.fn().mockResolvedValue({
          processes: [
            {
              state: "stopped",
              command: ["pnpm", "dev"],
              cwd: "/workspace/project",
            },
            {
              state: "running",
              command: ["pnpm", "test"],
              cwd: "/workspace/project",
            },
          ],
        }),
        checkpoint: vi.fn().mockResolvedValue({
          deployment: {
            deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
            status: "queued",
            handoff: "pending",
          },
        }),
        outline: vi.fn().mockResolvedValue({
          path: "src/a.ts",
          symbols: [
            {
              name: "save",
              kind: "function",
              container: "Editor",
              range: {
                start: { line: 2, character: 3 },
                end: { line: 4, character: 5 },
              },
            },
          ],
          truncated: false,
        }),
        definition: vi.fn().mockResolvedValue({
          locations: [
            {
              path: "src/definition.ts",
              range: {
                start: { line: 2, character: 3 },
                end: { line: 4, character: 5 },
              },
            },
          ],
          truncated: false,
          external_omitted: 2,
        }),
        references: vi.fn().mockResolvedValue({
          locations: [
            {
              path: "src/reference.ts",
              range: {
                start: { line: 2, character: 3 },
                end: { line: 4, character: 5 },
              },
            },
          ],
          truncated: false,
          external_omitted: 1,
        }),
        diagnostics: vi.fn().mockResolvedValue({
          scope: "changed",
          source_generation: 1,
          diagnostics: [
            {
              path: "src/a.ts",
              range: {
                start: { line: 2, character: 3 },
                end: { line: 4, character: 5 },
              },
              severity: "error",
              code: 2322,
              message: "Type mismatch",
            },
          ],
          scanned_files: 1,
          truncated: false,
        }),
        readText: vi.fn().mockResolvedValue({
          path: "src/a.ts",
          start_line: 1,
          end_line: 1,
          total_lines: 1,
          truncated: false,
          content: "hello",
        }),
      };
      const scopes = new Set([
        "projects:read",
        "projects:write",
        "workspace:read",
        "workspace:write",
        "workspace:exec",
      ]);
      const runner = createMcpToolRunner(scopes, {
        capture: vi.fn().mockReturnValue("err_test"),
      } as never);
      const handler = createMcpHandler(
        () => {
          const server = new McpServer({
            name: "vibeeasy-test",
            version: "0.1.0",
          });
          registerDeploymentsMcpTools(
            server,
            {
              production: async () => ({
                object: "production",
                project_id: observationProjectId,
                production_url: null,
                current: null,
                desired: observationDeployment,
                latest: observationDeployment,
              }),
              inspect: async () => observationDeployment,
              retry: async () => observationDeployment,
              cancel: async () => observationDeployment,
              history: async () => ({
                deployments: [observationDeployment],
                next_cursor: null,
                has_more: false,
              }),
            },
            { userId: "user-1" },
            runner,
          );
          registerProjectsMcpTools(
            server,
            projects as never,
            { userId: "user-1" },
            runner,
          );
          registerIdeMcpTools(
            server,
            ide as never,
            { userId: "user-1" },
            runner,
          );
          return server;
        },
        { legacy: "stateless", responseMode: "json" },
      );
      const client = new Client(
        { name: "minimal-contract", version: "1" },
        {
          versionNegotiation: {
            mode: mode === "legacy" ? "legacy" : { pin: "2026-07-28" },
          },
        },
      );
      const transport = new StreamableHTTPClientTransport(
        new URL("http://localhost/mcp"),
        {
          fetch: (input, init) => handler.fetch(new Request(input, init)),
        },
      );
      await client.connect(transport);
      try {
        async function request(
          method: string,
          params?: Record<string, unknown>,
        ) {
          if (method === "tools/list")
            return {
              ...(await client.listTools()),
              structuredContent: undefined,
              content: undefined,
              isError: undefined,
            };
          return {
            ...(await client.callTool({
              name: String(params?.name),
              arguments: params?.arguments as Record<string, unknown>,
            })),
            tools: [],
          } as {
            tools: Awaited<ReturnType<Client["listTools"]>>["tools"];
            structuredContent?: Record<string, unknown>;
            content?: { type: string; text?: string }[];
            isError?: boolean;
          };
        }

        // Both protocol generations consume the canonical error catalog; no
        // provider/session details become model text or structured results.
        for (const code of [
          "workspace.source_continuity_unknown",
          "workspace.checkpoint_completion_unknown",
        ] as const) {
          const error = new VibeEasyError(code, {
            cause: new Error("private-source-generation-token"),
          });
          ide.checkpoint.mockRejectedValueOnce(error);
          const failed = await request("tools/call", {
            name: "workspace.checkpoint",
            arguments: { project_id: observationProjectId },
          });
          expect(failed.isError).toBe(true);
          const text = String(failed.content?.[0]?.text);
          expect(JSON.parse(text)).toMatchObject({
            code,
            retry: "inspect_first",
            detail: error.definition.detail,
          });
          expect(text).toContain(
            code === "workspace.checkpoint_completion_unknown"
              ? "checkpoint is durable"
              : "continuation of your latest work",
          );
          expect(text).not.toContain("private-source-generation-token");
          expect(failed.structuredContent).toBeUndefined();
        }
        const listed = await request("tools/list");
        expect(
          listed.tools.map((tool: { name: string }) => tool.name).sort(),
        ).toEqual([
          "code.definition",
          "code.diagnostics",
          "code.outline",
          "code.references",
          "deployments.cancel",
          "deployments.inspect",
          "deployments.list",
          "deployments.retry",
          "production.inspect",
          "projects.catalog",
          "projects.create",
          "projects.database.enable",
          "projects.inspect",
          "projects.list",
          "projects.rename",
          "projects.search",
          "workspace.checkpoint",
          "workspace.edit",
          "workspace.ensure",
          "workspace.exec",
          "workspace.execution.cancel",
          "workspace.execution.inspect",
          "workspace.list",
          "workspace.logs",
          "workspace.processes",
          "workspace.read",
          "workspace.read_image",
          "workspace.status",
          "workspace.write",
        ]);

        for (const name of [
          "browser.open",
          "browser.inspect",
          "browser.interact",
          "browser.screenshot",
          "browser.close",
        ]) {
          expect(listed.tools.some((tool) => tool.name === name)).toBe(false);
          await expect(
            client.callTool({
              name,
              arguments: { project_id: observationProjectId },
            }),
          ).rejects.toThrow(/not found|unknown|unsupported/i);
        }
        expect(ide.ensure).not.toHaveBeenCalled();
        expect(ide.exec).not.toHaveBeenCalled();
        expect(ide.readImage).not.toHaveBeenCalled();

        // This server supplies no cross-tool instructions. These descriptions
        // must carry the consequential decisions for tool-only hosts in both eras.
        expect(client.getInstructions()).toBeUndefined();
        for (const [name, concepts] of [
          [
            "projects.create",
            [
              "Explicit new-app intent",
              "Manual/existing",
              "never recreate",
              "No brainstorm",
              "buy",
              "Lost response",
            ],
          ],
          [
            "workspace.checkpoint",
            [
              "Agents decide when",
              "not Live/browser proof",
              "Inspect unknown durability",
            ],
          ],
          [
            "workspace.exec",
            [
              "Playwright",
              "workspace.read_image",
              "workspace.execution.inspect",
            ],
          ],
        ] as const) {
          const description = listed.tools.find(
            (tool) => tool.name === name,
          )?.description;
          for (const concept of concepts)
            expect(description).toContain(concept);
        }

        // Verify all tools advertise outputSchema
        for (const tool of listed.tools) {
          expect(tool.outputSchema).toBeDefined();
        }

        for (const name of ["workspace.ensure"]) {
          const tool = listed.tools.find((tool) => tool.name === name);
          expect(JSON.stringify(tool?.outputSchema)).not.toMatch(
            /preview_url|"url"/,
          );
          const result = await request("tools/call", {
            name,
            arguments: {
              project_id: "prj_1",
            },
          });
          expect(result.isError).not.toBe(true);
          // Mocks above intentionally return navigation fields; neither text nor
          // structured content may transmit them across the machine boundary.
          expect(JSON.stringify(result)).not.toMatch(
            /preview\.example|preview_url|"url"/,
          );
        }

        ide.ensure.mockClear();

        // Both preparation paths may install dependencies/run customer code;
        // truthful hints are independent of the host's confirmation policy.
        for (const name of ["workspace.ensure"]) {
          expect(
            listed.tools.find((tool) => tool.name === name)?.annotations,
          ).toEqual({
            readOnlyHint: false,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: true,
          });
        }

        expect(
          listed.tools.find(
            (tool: { name: string }) => tool.name === "workspace.exec",
          )?.annotations?.idempotentHint,
        ).toBe(false);

        expect(
          listed.tools.find(
            (tool: { name: string }) => tool.name === "workspace.edit",
          )?.annotations,
        ).toEqual({
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
        });

        const catalogResult = await request("tools/call", {
          name: "projects.catalog",
          arguments: {},
        });
        expect(catalogResult.structuredContent).toEqual(
          FIXTURE_CREATION_CATALOG,
        );
        expect(projects.creationCatalog).toHaveBeenCalledWith({
          userId: "user-1",
        });
        const restricted = structuredClone(FIXTURE_CREATION_CATALOG);
        const [restrictedApp, restrictedBasic] = restricted.templates;
        if (!restrictedApp || !restrictedBasic)
          throw new Error("Missing catalog fixtures");
        restrictedBasic.inclusion = "not_included";
        restrictedBasic.availability = {
          available: false,
          reason: "not_included",
        };
        restrictedApp.inclusion = "unknown";
        restrictedApp.availability = {
          available: false,
          reason: "policy_unknown",
        };
        projects.creationCatalog.mockResolvedValueOnce(restricted);
        const restrictedResult = await request("tools/call", {
          name: "projects.catalog",
          arguments: {},
        });
        expect(restrictedResult.structuredContent).toEqual(restricted);
        const restrictedText = restrictedResult.content?.[0]?.text;
        expect(restrictedText).toContain(
          "available: false; reason: not_included",
        );
        expect(restrictedText).toContain(
          "available: false; reason: policy_unknown",
        );
        expect(restrictedText).toContain("never purchase or invent prices");
        projects.creationCatalog.mockRejectedValueOnce(
          new VibeEasyError("workspace.not_found"),
        );
        expect(
          (
            await request("tools/call", {
              name: "projects.catalog",
              arguments: {},
            })
          ).isError,
        ).toBe(true);
        expect(projects.create).not.toHaveBeenCalled();
        const catalogCalls = projects.creationCatalog.mock.calls.length;
        expect(
          (
            await request("tools/call", {
              name: "projects.catalog",
              arguments: { plan: "paid" },
            })
          ).isError,
        ).toBe(true);
        expect(projects.creationCatalog.mock.calls).toHaveLength(catalogCalls);

        // Call projects.list and verify structuredContent and compact text (NO full JSON stringification)
        const called = await request("tools/call", {
          name: "projects.list",
          arguments: {},
        });
        expect(called.structuredContent).toEqual({
          projects: [sampleProject],
          has_more: false,
          next_cursor: null,
        });
        expect(called.content).toEqual([
          {
            type: "text",
            text: 'Found 1 Project(s).\nMore results available: no\nnext_cursor: none\n- "Project 1" — project_id: prj_1; database_enabled: true',
          },
        ]);
        expect(projects.list).toHaveBeenCalledWith(
          { userId: "user-1" },
          { cursor: undefined, limit: undefined },
        );

        // Successful zero/one/multiple selections stay data, not server selection.
        for (const projectList of [
          [],
          [sampleProject],
          [sampleProject, { ...sampleProject, id: "prj_2", name: "Another" }],
        ]) {
          projects.list.mockResolvedValueOnce({
            projects: projectList,
            has_more: false,
            next_cursor: null,
          });
          const selection = await request("tools/call", {
            name: "projects.list",
            arguments: { limit: 3 },
          });
          expect(selection.isError).not.toBe(true);
          expect(selection.structuredContent).toMatchObject({
            projects: projectList,
          });
          expect(projects.create).not.toHaveBeenCalled();
        }
        projects.list.mockRejectedValueOnce(new VibeEasyError("auth.required"));
        const failedList = await request("tools/call", {
          name: "projects.list",
          arguments: {},
        });
        expect(failedList.isError).toBe(true);
        expect(JSON.parse(String(failedList.content?.[0]?.text))).toMatchObject(
          {
            code: "auth.required",
          },
        );
        expect(failedList.content).not.toEqual([
          { type: "text", text: "No projects found." },
        ]);
        expect(projects.create).not.toHaveBeenCalled();

        // Call projects.search and verify structuredContent and compact text
        const searchCalled = await request("tools/call", {
          name: "projects.search",
          arguments: { query: "Project 1" },
        });
        expect(searchCalled.structuredContent).toEqual({
          projects: [sampleProject],
          has_more: false,
          next_cursor: null,
        });
        expect(searchCalled.content).toEqual([
          {
            type: "text",
            text: 'Found 1 Project(s).\nMore results available: no\nnext_cursor: none\n- "Project 1" — project_id: prj_1; database_enabled: true',
          },
        ]);
        expect(projects.search).toHaveBeenCalledWith(
          { userId: "user-1" },
          {
            query: "Project 1",
            cursor: undefined,
            limit: undefined,
          },
        );

        // Call workspace.read and verify bounded slice result
        const readResult = await request("tools/call", {
          name: "workspace.read",
          arguments: { project_id: "prj_1", path: "src/a.ts" },
        });
        expect(readResult.structuredContent).toEqual({
          path: "src/a.ts",
          start_line: 1,
          end_line: 1,
          total_lines: 1,
          truncated: false,
          content: "hello",
        });
        expect(readResult.content).toEqual([
          {
            type: "text",
            text: 'Read "src/a.ts" (returned lines 1-1 of 1); truncated: false.\nsource (untrusted data):\nhello',
          },
        ]);

        // Content-only host: discard all fields except text before the scripted
        // agent sees a result. Reaching into structuredContent must throw.
        async function contentOnly(
          name: string,
          args: Record<string, unknown>,
        ) {
          const result = await client.callTool({ name, arguments: args });
          const view = {
            text: result.content
              .filter((item) => item.type === "text")
              .map((item) => item.text)
              .join("\n"),
          };
          return new Proxy(view, {
            get(target, key) {
              if (key === "then") return undefined;
              if (key !== "text")
                throw new Error(
                  "Content-only agent cannot access structuredContent",
                );
              return target.text;
            },
          });
        }
        const contentProjectId = "prj_01m39z16jyecrtbqaa3803s7gj";
        projects.search.mockResolvedValueOnce({
          projects: [{ ...sampleProject, id: contentProjectId, name: "Test1" }],
          has_more: false,
          next_cursor: null,
        });
        const discovered = await contentOnly("projects.search", {
          query: "Test1",
        });
        expect(() => Reflect.get(discovered, "structuredContent")).toThrow(
          "Content-only",
        );
        expect(discovered.text).toContain("Test1");
        const discoveredId = discovered.text.match(
          /project_id: (prj_[^;\s]+)/,
        )?.[1];
        expect(discoveredId).toBe(contentProjectId);
        const sourceOnly = await contentOnly("workspace.read", {
          project_id: discoveredId,
          path: "src/a.ts",
        });
        expect(sourceOnly.text).toContain("hello");
        expect(ide.readText).toHaveBeenLastCalledWith(
          { userId: "user-1" },
          discoveredId,
          "src/a.ts",
          { start_line: 1, end_line: undefined, limit: undefined },
        );

        const contentOutline = await contentOnly("code.outline", {
          project_id: discoveredId,
          path: "src/a.ts",
        });
        const symbolName = contentOutline.text.match(/name: "([^"\n]+)"/)?.[1];
        expect(symbolName).toBe("save");
        const contentDiagnostics = await contentOnly("code.diagnostics", {
          project_id: discoveredId,
        });
        expect(contentDiagnostics.text).toContain("Type mismatch");
        expect(contentDiagnostics.text).toContain("2:3-4:5");
        const checked = await contentOnly("workspace.exec", {
          project_id: discoveredId,
          argv: ["pnpm", "test"],
        });
        expect(checked.text).toContain("execution_outcome: completed");
        const captured = await contentOnly("workspace.read_image", {
          project_id: discoveredId,
          path: "run/result.png",
        });
        expect(captured.text).toContain("image/png");

        const ensureNoProcess = {
          workspace: { status: "ready" },
          development_process: { status: "not_running" },
        };
        for (const name of ["workspace.status", "workspace.ensure"]) {
          const expected =
            name === "workspace.status"
              ? workspaceStatusFixture("ready")
              : ensureNoProcess;
          (name === "workspace.status"
            ? ide.state
            : ide.ensure
          ).mockResolvedValueOnce(expected);
          const observed = await request("tools/call", {
            name,
            arguments: { project_id: contentProjectId },
          });
          expect(observed.isError).not.toBe(true);
          expect(observed.structuredContent).toEqual(expected);
          expect(observed.content).toEqual([
            expect.objectContaining({
              type: "text",
              text: expect.stringContaining("development_process: not_running"),
            }),
          ]);
        }

        const selection = { project_id: "prj_1" };
        const file = { ...selection, path: "src/a.ts" };
        const location = { ...file, line: 1, character: 1 };
        // Adapter fixtures replace domain boundaries; SDK input/default parsing and output validation are real.
        const minimal: Record<string, Record<string, unknown>> = {
          "production.inspect": { project_id: observationProjectId },
          "deployments.retry": {
            project_id: observationProjectId,
            deployment_id: observationDeploymentId,
          },
          "deployments.cancel": {
            project_id: observationProjectId,
            deployment_id: observationDeploymentId,
          },
          "deployments.inspect": {
            project_id: observationProjectId,
            deployment_id: observationDeploymentId,
          },
          "deployments.list": { project_id: observationProjectId },
          "projects.catalog": {},
          "projects.create": {
            name: "Project 1",
            template: "app",
            database_enabled: true,
          },
          "projects.list": {},
          "projects.search": { query: "Project" },
          "projects.inspect": selection,
          "projects.rename": { ...selection, name: "Renamed" },
          "projects.database.enable": selection,
          "workspace.status": selection,
          "workspace.ensure": selection,
          "workspace.list": selection,
          "workspace.read": file,
          "workspace.read_image": { ...selection, path: "run/result.png" },
          "workspace.write": { ...file, content: "hello" },
          "workspace.edit": { ...file, old_text: "hello", new_text: "hi" },
          "workspace.exec": { ...selection, argv: ["pnpm", "test"] },
          "workspace.execution.inspect": {
            ...selection,
            execution_id: observedExecutionId,
          },
          "workspace.execution.cancel": {
            ...selection,
            execution_id: observedExecutionId,
          },
          "workspace.logs": selection,
          "workspace.processes": selection,
          "workspace.checkpoint": selection,
          "code.outline": file,
          "code.definition": location,
          "code.references": location,
          "code.diagnostics": selection,
        };
        expect(Object.keys(minimal).sort()).toEqual(
          listed.tools.map((t) => t.name).sort(),
        );
        expect((await request("tools/list")).tools).toEqual(listed.tools);
        expect(Object.keys(presentation).sort()).toEqual(
          listed.tools.map((tool) => tool.name).sort(),
        );
        // Generated inventory: every discovered tool is schema-checked, called,
        // bounded and checked for its explicit actionable content disposition.
        for (const [name, args] of Object.entries(minimal)) {
          const tool = listed.tools.find((t) => t.name === name);
          expect(tool?.inputSchema.required ?? [], name).toEqual(
            Object.keys(args),
          );
          const result = await request("tools/call", { name, arguments: args });
          expect(result.isError, name).not.toBe(true);
          expect(result.structuredContent, name).toBeDefined();
          const disposition = presentation[name as keyof typeof presentation];
          const properties = tool?.outputSchema?.properties ?? {};
          for (const field of disposition.fields)
            expect(
              properties,
              `${name}: ${disposition.category}`,
            ).toHaveProperty(field);
          const text =
            result.content
              ?.filter((item) => item.type === "text")
              .map((item) => item.text)
              .join("\n") ?? "";
          for (const value of disposition.values)
            expect(text, name).toContain(value);
          expect(
            new TextEncoder().encode(text).byteLength,
            name,
          ).toBeLessThanOrEqual(MAX_MCP_MODEL_TEXT_BYTES);
          const imageBlocks =
            result.content?.filter((item) => item.type === "image") ?? [];
          expect(imageBlocks.length, name).toBe(
            disposition.category === "image" ? 1 : 0,
          );
          expect(text, name).not.toContain("AQID");
          if (disposition.category === "image")
            expect(result.structuredContent).not.toHaveProperty("bytes");
        }
        for (const path of [
          "../project/private",
          "/etc/shadow",
          "https://example.test/a.png",
          "run/../result.png",
        ]) {
          const before = ide.readImage.mock.calls.length;
          const denied = await request("tools/call", {
            name: "workspace.read_image",
            arguments: { project_id: observationProjectId, path },
          });
          expect(denied.isError).toBe(true);
          expect(ide.readImage.mock.calls).toHaveLength(before);
        }
        ide.readImage.mockRejectedValueOnce(
          new VibeEasyError("workspace.file_not_found"),
        );
        const absentImage = await request("tools/call", {
          name: "workspace.read_image",
          arguments: { project_id: observationProjectId, path: "missing.png" },
        });
        expect(absentImage.isError).toBe(true);
        expect(
          absentImage.content?.filter((item) => item.type === "image"),
        ).toHaveLength(0);

        for (const code of [
          "project.entitlement_required",
          "project.entitlement_unknown",
        ] as const) {
          projects.enableDatabase.mockRejectedValueOnce(
            new VibeEasyError(code),
          );
          const result = await request("tools/call", {
            name: "projects.database.enable",
            arguments: selection,
          });
          expect(result.isError).toBe(true);
          // Content-only hosts receive the same actionable denial as structured hosts.
          expect(JSON.parse(String(result.content?.[0]?.text))).toMatchObject({
            code,
            retry: "after_user_action",
            next_action: "open_dashboard",
          });
          expect(result.structuredContent).toBeUndefined();
        }
        expect(ide.listFiles).toHaveBeenLastCalledWith(
          { userId: "user-1" },
          "prj_1",
          undefined,
        );
        expect(ide.readText).toHaveBeenLastCalledWith(
          { userId: "user-1" },
          "prj_1",
          "src/a.ts",
          { start_line: 1, end_line: undefined, limit: undefined },
        );
        expect(ide.editFile).toHaveBeenLastCalledWith(
          { userId: "user-1" },
          "prj_1",
          {
            path: "src/a.ts",
            old_text: "hello",
            new_text: "hi",
            replace_all: false,
          },
        );
        expect(ide.diagnostics).toHaveBeenLastCalledWith(
          { userId: "user-1" },
          "prj_1",
          "changed",
          200,
        );
        const readSchema = listed.tools.find((t) => t.name === "workspace.read")
          ?.inputSchema.properties as Record<
          string,
          { description?: string; default?: unknown }
        >;
        expect(readSchema.path?.description).toContain("/workspace/project");
        expect(readSchema.start_line?.default).toBe(1);
        expect(readSchema.limit?.description).toContain("lines, not bytes");
        for (const [name, property, meaning] of [
          ["projects.inspect", "project_id", "returned by projects"],
          ["projects.list", "cursor", "Opaque next_cursor"],
          ["workspace.list", "path", "root children"],
          ["workspace.exec", "argv", "Argument array"],
          ["workspace.edit", "old_text", "never fuzzy"],
          ["code.definition", "character", "One-based"],
          ["code.diagnostics", "scope", "HEAD"],
        ] as const) {
          const properties = listed.tools.find((t) => t.name === name)
            ?.inputSchema.properties as Record<
            string,
            { description?: string }
          >;
          expect(
            properties[property]?.description,
            `${name}.${property}`,
          ).toContain(meaning);
        }

        await expect(
          client.callTool({
            name: "workspace.read",
            arguments: { ...file, start_line: 10, end_line: 1 },
          }),
        ).resolves.toMatchObject({ isError: true });
        const processes = await request("tools/call", {
          name: "workspace.processes",
          arguments: selection,
        });
        expect(processes.content?.[0]?.text).toContain(
          'state: "running"; cwd: "/workspace/project"; argv: "pnpm" "test"',
        );
        projects.list.mockResolvedValueOnce({
          projects: Array.from({ length: 100 }, () => sampleProject),
          has_more: true,
          next_cursor: "opaque",
        });
        const largeList = await request("tools/call", {
          name: "projects.list",
          arguments: {},
        });
        expect(largeList.content?.[0]?.text).toContain(
          "More results available: yes\nnext_cursor: opaque",
        );
        expect(largeList.content?.[0]?.text).toContain("project_id: prj_1");
        ide.ensure.mockRejectedValueOnce(
          new VibeEasyError("workspace.outcome_unknown", {
            cause: new Error("lost provider response"),
          }),
        );
        const unknownEnsure = await request("tools/call", {
          name: "workspace.ensure",
          arguments: selection,
        });
        expect(unknownEnsure.isError).toBe(true);
        expect(
          JSON.parse(String(unknownEnsure.content?.[0]?.text)),
        ).toMatchObject({
          code: "workspace.outcome_unknown",
          retry: "inspect_first",
        });
        ide.checkpoint.mockRejectedValueOnce(
          new VibeEasyError("workspace.checkpoint_runtime_unavailable", {
            cause: new Error("restart failed"),
          }),
        );
        const saved = await request("tools/call", {
          name: "workspace.checkpoint",
          arguments: selection,
        });
        expect(saved.isError).toBe(true);
        expect(JSON.parse(String(saved.content?.[0]?.text))).toMatchObject({
          code: "workspace.checkpoint_runtime_unavailable",
          next_action: "ensure_workspace",
        });
        ide.ensure.mockClear();
        const createInput = {
          name: "Project 1",
          template: "app",
          database_enabled: true,
        };
        const createTool = listed.tools.find(
          (tool) => tool.name === "projects.create",
        );
        expect(createTool?.annotations).toEqual({
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        });
        projects.create.mockClear();
        const creation = await request("tools/call", {
          name: "projects.create",
          arguments: createInput,
        });
        expect(creation.isError).not.toBe(true);
        expect(projects.create).toHaveBeenCalledWith(
          { userId: "user-1" },
          createInput,
        );
        expect(creation.structuredContent).toEqual(sampleProject);
        expect(creation.content?.[0]?.text).toContain(
          "Creation does not establish Working or Live readiness",
        );
        projects.create.mockClear();
        for (const invalid of [
          { name: "Only name" },
          { ...createInput, workspace_id: "forged" },
          { ...createInput, paid: true },
          { ...createInput, accounts_enabled: true },
          { ...createInput, template: "premium" },
        ]) {
          expect(
            (
              await request("tools/call", {
                name: "projects.create",
                arguments: invalid,
              })
            ).isError,
          ).toBe(true);
        }
        expect(projects.create).not.toHaveBeenCalled();
        scopes.delete("projects:write");
        expect(
          (
            await request("tools/call", {
              name: "projects.create",
              arguments: createInput,
            })
          ).isError,
        ).toBe(true);
        expect(projects.create).not.toHaveBeenCalled();
        scopes.add("projects:write");
        for (const code of [
          "project.entitlement_required",
          "project.entitlement_unknown",
          "project.quota_exceeded",
          "project.slug_conflict",
          "workspace.not_found",
        ] as const) {
          projects.create.mockRejectedValueOnce(new VibeEasyError(code));
          const denied = await request("tools/call", {
            name: "projects.create",
            arguments: createInput,
          });
          expect(denied.isError).toBe(true);
          expect(denied.content?.[0]?.text).toContain(code);
        }

        scopes.delete("workspace:write");
        const denied = await request("tools/call", {
          name: "workspace.ensure",
          arguments: { project_id: "prj_1" },
        });
        expect(denied.isError).toBe(true);
        expect(ide.ensure).not.toHaveBeenCalled();
      } finally {
        await client.close();
      }
    },
  );

  it("registers the complete projects and workspace surface with output schemas and expected scopes", async () => {
    const { server, tools } = fakeServer();
    const scopes: string[] = [];
    const run = passthroughRunner(scopes);
    const actor = { userId: "user-1" };

    const projects = {
      list: vi.fn().mockResolvedValue({
        projects: [],
        has_more: false,
        next_cursor: null,
      }),
      search: vi.fn().mockResolvedValue({
        projects: [],
        has_more: false,
        next_cursor: null,
      }),
      get: vi.fn().mockResolvedValue({ id: "prj_1" }),
      create: vi.fn().mockResolvedValue({ id: "prj_1" }),
      rename: vi.fn().mockResolvedValue({ id: "prj_1", name: "Renamed" }),
    };
    const ide = {
      state: vi.fn().mockResolvedValue(workspaceStatusFixture("ready")),
      ensure: vi.fn().mockResolvedValue({
        workspace: { status: "ready" },
        development_process: { status: "not_running" },
        preview_url: "https://sandbox.vibeeasy.dev/s/token/",
      }),
      readText: vi.fn().mockResolvedValue({
        path: "src/a.ts",
        start_line: 1,
        end_line: 1,
        total_lines: 1,
        truncated: false,
        content: "hello",
      }),
      readFile: vi.fn().mockResolvedValue(new TextEncoder().encode("hello")),
      writeFile: vi.fn().mockResolvedValue(undefined),
      editFile: vi.fn().mockResolvedValue({
        path: "src/a.ts",
        replacements: 1,
        changed: true,
      }),
      listFiles: vi.fn().mockResolvedValue({
        files: [{ path: "src", is_dir: true, size: 0 }],
        truncated: false,
      }),
      exec: vi.fn().mockResolvedValue({
        ...executionFields,
        exit_code: 0,
        stdout: "ok",
        stderr: "",
        truncated: false,
        execution_outcome: "completed",
      }),
      logs: vi.fn().mockResolvedValue({
        process_id: "internal-process",
        stdout: "log",
        stderr: "",
        truncated: false,
        status: "running",
      }),
      processes: vi.fn().mockResolvedValue({
        processes: [
          {
            id: "internal-process",
            pid: 123,
            state: "running",
            command: ["pnpm", "dev"],
            cwd: "/workspace/project",
          },
        ],
      }),
      checkpoint: vi.fn().mockResolvedValue({
        commit_sha: "a".repeat(40),
        branch: "vibeeasy/dev",
        deployment: {
          deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
          status: "queued",
          handoff: "pending",
        },
      }),
    };

    registerProjectsMcpTools(server, projects as never, actor, run);
    registerIdeMcpTools(server, ide as never, actor, run);

    expect([...tools.keys()].sort()).toEqual(
      [
        "code.definition",
        "code.diagnostics",
        "code.outline",
        "code.references",
        "projects.catalog",
        "projects.create",
        "projects.database.enable",
        "projects.inspect",
        "projects.list",
        "projects.rename",
        "projects.search",
        "workspace.checkpoint",
        "workspace.edit",
        "workspace.ensure",
        "workspace.exec",
        "workspace.execution.cancel",
        "workspace.execution.inspect",
        "workspace.list",
        "workspace.logs",
        "workspace.processes",
        "workspace.read",
        "workspace.read_image",
        "workspace.status",
        "workspace.write",
      ].sort(),
    );

    // Verify all tools configured outputSchema
    for (const [name, tool] of tools) {
      expect(
        tool.config.outputSchema,
        `Tool ${name} missing outputSchema`,
      ).toBeDefined();
    }

    await tools.get("projects.list")?.handler({} as never);
    await tools.get("projects.search")?.handler({ query: "Demo" } as never);
    await tools
      .get("projects.inspect")
      ?.handler({ project_id: "prj_1" } as never);
    await tools.get("projects.rename")?.handler({
      project_id: "prj_1",
      name: "Renamed",
    } as never);
    expect(projects.rename).toHaveBeenCalledWith(expect.anything(), "prj_1", {
      name: "Renamed",
    });
    expect(tools.has("projects.archive")).toBe(false);
    expect(tools.has("projects.reopen")).toBe(false);
    await tools
      .get("workspace.status")
      ?.handler({ project_id: "prj_1" } as never);
    await tools
      .get("workspace.ensure")
      ?.handler({ project_id: "prj_1" } as never);
    await tools
      .get("workspace.read")
      ?.handler({ project_id: "prj_1", path: "src/a.ts" } as never);
    await tools.get("workspace.write")?.handler({
      project_id: "prj_1",
      path: "src/a.ts",
      content: "next",
    } as never);
    await tools.get("workspace.edit")?.handler({
      project_id: "prj_1",
      path: "src/a.ts",
      old_text: "hello",
      new_text: "world",
    } as never);
    await tools
      .get("workspace.list")
      ?.handler({ project_id: "prj_1", path: "src" } as never);
    await tools
      .get("workspace.exec")
      ?.handler({ project_id: "prj_1", argv: ["pnpm", "test"] } as never);
    await tools
      .get("workspace.logs")
      ?.handler({ project_id: "prj_1" } as never);
    await tools
      .get("workspace.processes")
      ?.handler({ project_id: "prj_1" } as never);
    await tools
      .get("workspace.checkpoint")
      ?.handler({ project_id: "prj_1", message: "save" } as never);

    expect(scopes).toEqual([
      "projects:read",
      "projects:read",
      "projects:read",
      "projects:write",
      "workspace:read",
      "workspace:write",
      "workspace:read",
      "workspace:write",
      "workspace:write",
      "workspace:read",
      "workspace:exec",
      "workspace:read",
      "workspace:read",
      "workspace:write",
    ]);
    expect(ide.writeFile).toHaveBeenCalledWith(
      actor,
      "prj_1",
      "src/a.ts",
      new TextEncoder().encode("next"),
    );
    expect(ide.editFile).toHaveBeenCalledWith(actor, "prj_1", {
      path: "src/a.ts",
      old_text: "hello",
      new_text: "world",
      replace_all: undefined,
    });
    expect(ide.readText).toHaveBeenCalledWith(actor, "prj_1", "src/a.ts", {
      start_line: undefined,
      end_line: undefined,
      limit: undefined,
    });
  });

  it("keeps provider identities out of MCP workspace results", async () => {
    const { server, tools } = fakeServer();
    const actor = { userId: "user-1" };
    const run = passthroughRunner([]);
    const ide = {
      logs: vi.fn().mockResolvedValue({
        stdout: "log",
        stderr: "",
        truncated: false,
        status: "running",
      }),
      processes: vi.fn().mockResolvedValue({
        processes: [
          {
            state: "running",
            command: ["pnpm", "dev"],
            cwd: "/workspace/project",
          },
        ],
      }),
      checkpoint: vi.fn().mockResolvedValue({
        commit_sha: "a".repeat(40),
        branch: "vibeeasy/dev",
        deployment: {
          deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
          status: "queued",
          handoff: "pending",
        },
      }),
    } as never;

    registerIdeMcpTools(server, ide, actor, run);

    const logs = (await tools
      .get("workspace.logs")
      ?.handler({ project_id: "prj_1" } as never)) as {
      structuredContent: unknown;
    };
    const processes = (await tools
      .get("workspace.processes")
      ?.handler({ project_id: "prj_1" } as never)) as {
      structuredContent: unknown;
    };
    const checkpoint = (await tools
      .get("workspace.checkpoint")
      ?.handler({ project_id: "prj_1" } as never)) as {
      structuredContent: unknown;
    };

    expect(logs.structuredContent).toEqual({
      stdout: "log",
      stderr: "",
      truncated: false,
      status: "running",
    });
    expect(processes.structuredContent).toEqual({
      processes: [
        {
          state: "running",
          command: ["pnpm", "dev"],
          cwd: "/workspace/project",
        },
      ],
    });
    expect(checkpoint.structuredContent).toEqual({
      checkpointed: true,
      deployment: {
        deployment_id: "dep_01m39z16jyecrtbqaa3803s7gj",
        status: "queued",
        handoff: "pending",
      },
    });
  });

  it("preserves unknown exec outcomes and marks exec non-idempotent", async () => {
    const { server, tools } = fakeServer();
    const result = {
      ...executionFields,
      status: "running" as const,
      command_status: "unknown",
      activity: "active" as const,
      exit_code: -1,
      stdout: "",
      stderr: "Command timed out",
      truncated: false,
      execution_outcome: "unknown" as const,
    };
    const ide = { exec: vi.fn().mockResolvedValue(result) } as never;

    registerIdeMcpTools(
      server,
      ide,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    const response = (await tools
      .get("workspace.exec")
      ?.handler({ project_id: "prj_1", argv: ["sleep", "60"] } as never)) as {
      structuredContent: unknown;
      content: { text: string }[];
    };

    expect(response.structuredContent).toEqual(result);
    expect(response.content[0]?.text).toContain("execution_outcome: unknown");
    expect(response.content[0]?.text).not.toContain("exited");
    expect(
      tools.get("workspace.exec")?.config.annotations?.idempotentHint,
    ).toBe(false);
    expect(tools.get("workspace.exec")?.config.description).toContain(
      "not exactly-once",
    );
  });

  it("renders a resumed nonzero command as failed in content-only MCP", async () => {
    const { server, tools } = fakeServer();
    const result = {
      ...executionFields,
      exit_code: 2,
      stdout: "",
      stderr: "test failed",
      truncated: false,
      execution_outcome: "completed" as const,
    };
    registerIdeMcpTools(
      server,
      { inspectExecution: vi.fn().mockResolvedValue(result) } as never,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    const response = (await tools.get("workspace.execution.inspect")?.handler({
      project_id: "prj_1",
      execution_id: observedExecutionId,
    } as never)) as {
      content: { text: string }[];
      structuredContent: unknown;
    };
    expect(response.content[0]?.text).toContain("command failed");
    expect(response.content[0]?.text).toContain("exit_code: 2");
    expect(response.content[0]?.text).toContain("test failed");
    expect(response.structuredContent).toEqual(result);
  });

  it("does not call a timed-out command successful even if its observed exit is zero", async () => {
    const { server, tools } = fakeServer();
    const result = {
      ...executionFields,
      command_status: "timed_out",
      exit_code: 0,
      stdout: "",
      stderr: "",
      execution_outcome: "completed" as const,
    };
    registerIdeMcpTools(
      server,
      {
        exec: vi.fn().mockResolvedValue(result),
        inspectExecution: vi.fn().mockResolvedValue(result),
      } as never,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    for (const [name, input] of [
      ["workspace.exec", { project_id: "prj_1", argv: ["sleep", "60"] }],
      [
        "workspace.execution.inspect",
        { project_id: "prj_1", execution_id: observedExecutionId },
      ],
    ] as const) {
      const response = (await tools.get(name)?.handler(input as never)) as {
        content: { text: string }[];
      };
      expect(response.content[0]?.text).toContain("command failed");
      expect(response.content[0]?.text).not.toContain("command passed");
    }
  });

  it("renders ambiguous Project matches and lifecycle state without provider metadata", async () => {
    const { server, tools } = fakeServer();
    const matches = {
      projects: [
        {
          name: "Test1",
          id: "prj_first",
          database_enabled: false,
        },
        {
          name: "Test1 old",
          id: "prj_second",
          database_enabled: true,
        },
      ],
      has_more: true,
      next_cursor: "opaque-next-page",
    };
    registerProjectsMcpTools(
      server,
      { search: vi.fn().mockResolvedValue(matches) } as never,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    const result = (await tools
      .get("projects.search")
      ?.handler({ query: "Test1" } as never)) as {
      content: { text: string }[];
      structuredContent: unknown;
    };
    expect(result.content[0]?.text).toContain(
      '"Test1" — project_id: prj_first; database_enabled: false',
    );
    expect(result.content[0]?.text).toContain(
      '"Test1 old" — project_id: prj_second; database_enabled: true',
    );
    expect(result.content[0]?.text).toContain("next_cursor: opaque-next-page");
    expect(result.structuredContent).toEqual(matches);
  });

  it.each(["projects.list", "projects.search"])(
    "bounds %s text while retaining the full canonical page and cursor",
    async (name) => {
      const { server, tools } = fakeServer();
      const value = {
        projects: Array.from({ length: 100 }, (_, i) => ({
          name: "界".repeat(255),
          id: `prj_${i}`,
          database_enabled: true,
        })),
        has_more: true,
        next_cursor: "opaque-next-page",
      };
      registerProjectsMcpTools(
        server,
        {
          list: vi.fn().mockResolvedValue(value),
          search: vi.fn().mockResolvedValue(value),
        } as never,
        { userId: "user-1" },
        passthroughRunner([]),
      );
      const result = (await tools
        .get(name)
        ?.handler({ query: "界" } as never)) as {
        content: { text: string }[];
        structuredContent: unknown;
      };
      const text = result.content[0]?.text ?? "";
      expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
        MAX_MCP_MODEL_TEXT_BYTES,
      );
      expect(text).toContain("project_id: prj_0");
      expect(text).not.toContain("project_id: prj_99");
      expect(text).toContain("Model-visible text truncated");
      expect(text).toContain("next_cursor: opaque-next-page");
      expect(text).toContain("next_cursor advances beyond this page");
      expect(result.structuredContent).toEqual(value);
    },
  );

  it("renders actual file and directory entries with incomplete listing guidance", async () => {
    const { server, tools } = fakeServer();
    const value = {
      files: [
        { path: "src", is_dir: true, size: 0 },
        { path: "PROJECT.md", is_dir: false, size: 42 },
      ],
      truncated: true,
    };
    registerIdeMcpTools(
      server,
      { listFiles: vi.fn().mockResolvedValue(value) } as never,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    const result = (await tools
      .get("workspace.list")
      ?.handler({ project_id: "prj_1" } as never)) as {
      content: { text: string }[];
      structuredContent: unknown;
    };
    expect(result.content[0]?.text).toContain('directory: "src"');
    expect(result.content[0]?.text).toContain('file: "PROJECT.md"; size: 42');
    expect(result.content[0]?.text).toContain("truncated: true");
    expect(result.content[0]?.text).toContain("List a child directory");
    expect(result.structuredContent).toEqual(value);
  });

  it.each([
    "workspace.read",
    "workspace.exec",
    "workspace.logs",
    "workspace.processes",
    "workspace.list",
  ])("bounds %s model text without changing structured truth", async (name) => {
    const { server, tools } = fakeServer();
    const large = "😀界".repeat(MAX_MCP_MODEL_TEXT_BYTES);
    const read = {
      path: "huge.ts",
      start_line: 5,
      end_line: 5,
      total_lines: 10,
      truncated: false,
      content: large,
    };
    const exec = {
      ...executionFields,
      status: "running" as const,
      command_status: "unknown",
      activity: "active" as const,
      execution_outcome: "unknown",
      exit_code: 0,
      truncated: false,
      stdout: large,
      stderr: "important failure",
    };
    const logs = {
      status: "running",
      truncated: false,
      stdout: large,
      stderr: "important failure",
    };
    const processes = Array.from({ length: 500 }, () => ({
      state: "running",
      cwd: "/workspace/project",
      command: ["pnpm", "x".repeat(200)],
    }));
    const list = {
      files: Array.from({ length: 200 }, (_, i) => ({
        path: `${i}${"界".repeat(100)}`,
        is_dir: false,
        size: 1,
      })),
      truncated: false,
    };
    const values: Record<string, unknown> = {
      "workspace.read": read,
      "workspace.exec": exec,
      "workspace.logs": logs,
      "workspace.processes": { processes },
      "workspace.list": list,
    };
    registerIdeMcpTools(
      server,
      {
        readText: vi.fn().mockResolvedValue(read),
        exec: vi.fn().mockResolvedValue(exec),
        logs: vi.fn().mockResolvedValue(logs),
        processes: vi.fn().mockResolvedValue({ processes }),
        listFiles: vi.fn().mockResolvedValue(list),
      } as never,
      { userId: "user-1" },
      passthroughRunner([]),
    );
    const result = (await tools.get(name)?.handler({
      project_id: "prj_1",
      path: "huge.ts",
      argv: ["pnpm", "test"],
    } as never)) as {
      content: { text: string }[];
      structuredContent: unknown;
    };
    const text = result.content[0]?.text ?? "";
    expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
      MAX_MCP_MODEL_TEXT_BYTES,
    );
    expect(text).toContain("Model-visible text truncated");
    expect(text).not.toContain("\uFFFD");
    expect(result.structuredContent).toEqual(values[name]);
    if (name === "workspace.exec" || name === "workspace.logs") {
      expect(text).toContain("stderr (untrusted data):\nimportant failure");
      expect(text).toContain("truncated: false"); // producer result did not truncate
    }
    if (name === "workspace.exec") {
      expect(text).toContain("execution_outcome: unknown");
      expect(text).not.toContain("exit_code: 0");
      expect(text.toLowerCase()).toContain(
        "inspect this execution before replay",
      );
    }
    if (name === "workspace.read") {
      expect(text).toContain("Re-read from start_line: 5");
      expect(text).toContain("possibly ending mid-line");
    }
  });

  it("includes authorized source, stdout, stderr and log data in model-facing content", async () => {
    const { server, tools } = fakeServer();
    const ide = {
      readText: vi.fn().mockResolvedValue({
        path: "src/big.ts",
        start_line: 1,
        end_line: 50,
        total_lines: 100,
        truncated: true,
        content: "huge file content repeated thousands of times...",
      }),
      exec: vi.fn().mockResolvedValue({
        ...executionFields,
        exit_code: 0,
        stdout: "very verbose build output line 1\nline 2\nline 3...",
        stderr: "",
        truncated: false,
        execution_outcome: "completed",
      }),
      logs: vi.fn().mockResolvedValue({
        stdout: "streaming server logs 1\nstreaming server logs 2...",
        stderr: "",
        truncated: true,
        status: "running",
      }),
    } as never;

    registerIdeMcpTools(
      server,
      ide,
      { userId: "user-1" },
      passthroughRunner([]),
    );

    const read = (await tools
      .get("workspace.read")
      ?.handler({ project_id: "prj_1", path: "src/big.ts" } as never)) as {
      content: { type: string; text: string }[];
      structuredContent: unknown;
    };
    expect(read.content[0]?.text).toContain("returned lines 1-50 of 100");
    expect(read.content[0]?.text).toContain("truncated: true");
    expect(read.content[0]?.text).toContain("start_line: 51");
    expect(read.content[0]?.text).toContain("huge file content");

    const exec = (await tools
      .get("workspace.exec")
      ?.handler({ project_id: "prj_1", argv: ["pnpm", "build"] } as never)) as {
      content: { type: string; text: string }[];
      structuredContent: unknown;
    };
    expect(exec.content[0]?.text).toContain(
      "execution_outcome: completed; exit_code: 0; command passed",
    );
    expect(exec.content[0]?.text).toContain("very verbose build output");

    const logs = (await tools
      .get("workspace.logs")
      ?.handler({ project_id: "prj_1" } as never)) as {
      content: { type: string; text: string }[];
      structuredContent: unknown;
    };
    expect(logs.content[0]?.text).toContain(
      'Process logs ("running"); truncated: true',
    );
    expect(logs.content[0]?.text).toContain("streaming server logs");
  });
});

describe("Code/browser content portability bounds", () => {
  const range = {
    start: { line: 2, character: 3 },
    end: { line: 4, character: 5 },
  };
  const actor = { userId: "user-1" };
  const runner = () =>
    createMcpToolRunner(new Set(["workspace:read", "workspace:write"]), {
      capture: vi.fn().mockReturnValue("err_test"),
    } as never);

  it.each(["outline", "definition", "references", "diagnostics"] as const)(
    "bounds code.%s as whole UTF-8 rows with truthful producer metadata",
    async (kind) => {
      const { server, tools } = fakeServer();
      const path = `src/${"界".repeat(250)}.ts`;
      const value =
        kind === "outline"
          ? {
              path: "src/a.ts",
              symbols: Array.from({ length: MAX_OUTLINE_SYMBOLS }, (_, i) => ({
                name: `symbol-${i}-${"😀".repeat(90)}`,
                kind: "function",
                container: "Parent",
                range,
              })),
              truncated: true,
            }
          : kind === "diagnostics"
            ? {
                scope: "changed",
                source_generation: 9,
                scanned_files: 100,
                diagnostics: Array.from(
                  { length: MAX_CODE_DIAGNOSTICS },
                  () => ({
                    path,
                    range,
                    severity: "warning",
                    code: 42,
                    message: "診".repeat(MAX_CODE_DIAGNOSTIC_MESSAGE),
                  }),
                ),
                truncated: true,
              }
            : {
                locations: Array.from({ length: MAX_CODE_LOCATIONS }, () => ({
                  path,
                  range,
                })),
                truncated: true,
                external_omitted: 3,
              };
      registerIdeMcpTools(
        server,
        { [kind]: vi.fn().mockResolvedValue(value) } as never,
        actor,
        runner(),
      );
      const result = (await tools.get(`code.${kind}`)?.handler({
        project_id: "prj_1",
        path: "src/a.ts",
        line: 2,
        character: 3,
        scope: "changed",
        limit: 200,
      } as never)) as {
        content: { text: string }[];
        structuredContent: unknown;
      };
      const text = result.content[0]?.text ?? "";
      expect(result.structuredContent).toEqual(value);
      expect(new TextEncoder().encode(text).byteLength).toBeLessThanOrEqual(
        MAX_MCP_MODEL_TEXT_BYTES,
      );
      expect(text).toContain("Model-visible text truncated");
      expect(text).toContain("truncated: true");
      expect(text).toContain("2:3-4:5");
      expect(text).not.toContain("�");
      if (kind === "outline") {
        expect(text).toContain("symbol-0-");
        expect(text).toContain('container: "Parent"');
        expect(text).not.toContain("symbol-199-");
      } else if (kind === "diagnostics") {
        expect(text).toContain(
          `message: "${"診".repeat(MAX_CODE_DIAGNOSTIC_MESSAGE)}"`,
        );
        expect(text).toContain("source_generation: 9");
      } else expect(text).toContain("external_omitted: 3");
    },
  );
});

describe("MCP tool runner", () => {
  it("emits screenshot bytes once as typed image content with metadata only in structuredContent", async () => {
    const runner = createMcpToolRunner(new Set(["workspace:read"]), {
      capture: vi.fn(),
    } as never);
    const result = await runner(
      "workspace:read",
      async () => ({
        bytes: new Uint8Array([1, 2, 3]),
        mime_type: "image/jpeg",
        width: 640,
        height: 480,
      }),
      {
        summary: (v) => `Browser screenshot: ${v.width}×${v.height} JPEG.`,
        image: (v) => ({ bytes: v.bytes, mimeType: v.mime_type }),
        structured: ({ mime_type, width, height }) => ({
          mime_type,
          width,
          height,
        }),
      },
    );
    expect(result).toEqual({
      content: [
        { type: "text", text: "Browser screenshot: 640×480 JPEG." },
        { type: "image", data: "AQID", mimeType: "image/jpeg" },
      ],
      structuredContent: { mime_type: "image/jpeg", width: 640, height: 480 },
    });
  });
  it("returns structured content for successful tools with compact text summary", async () => {
    const runner = createMcpToolRunner(new Set(["workspace:read"]), {
      capture: vi.fn(),
    } as never);
    const result = await runner("workspace:read", async () => ({
      status: "ready",
    }));

    expect(result).toMatchObject({
      structuredContent: { status: "ready" },
      content: [{ type: "text", text: "Status: ready" }],
    });
  });

  it("uses custom summary when provided", async () => {
    const runner = createMcpToolRunner(new Set(["workspace:write"]), {
      capture: vi.fn(),
    } as never);
    const result = await runner(
      "workspace:write",
      async () => ({ path: "src/a.ts", written: true }),
      { summary: (v) => `Successfully wrote file ${v.path}` },
    );

    expect(result).toMatchObject({
      structuredContent: { path: "src/a.ts", written: true },
      content: [{ type: "text", text: "Successfully wrote file src/a.ts" }],
    });
  });

  it("rejects a missing scope before invoking the action", async () => {
    const action = vi.fn();
    const runner = createMcpToolRunner(new Set(), {
      capture: vi.fn(),
    } as never);

    await expect(runner("workspace:write", action)).rejects.toBeTruthy();
    expect(action).not.toHaveBeenCalled();
  });

  it("maps domain failures to safe MCP tool errors", async () => {
    const runner = createMcpToolRunner(new Set(["workspace:read"]), {
      capture: vi.fn().mockReturnValue("err_test"),
    } as never);
    const result = await runner("workspace:read", async () => {
      throw new Error("provider secret payload");
    });

    expect(result).toMatchObject({ isError: true });
    expect(JSON.stringify(result)).not.toContain("provider secret payload");
    expect(JSON.stringify(result)).toContain("err_test");
  });
});

describe("registerVibeEasyTool and registry metadata", () => {
  it("fails fast if required metadata is missing", () => {
    const { server } = fakeServer();
    const runner = vi.fn() as never;

    expect(() =>
      registerVibeEasyTool(
        server,
        runner,
        {
          name: "",
          scope: "projects:read",
          description: "test",
          inputSchema: z.object({}),
          outputSchema: z.object({}),
          consequence: "READ",
          retry: "safe",
        },
        async () => ({}),
      ),
    ).toThrow(/missing name, scope, or description/);

    expect(() =>
      registerVibeEasyTool(
        server,
        runner,
        {
          name: "test.tool",
          scope: "projects:read",
          description: "test",
          inputSchema: z.object({}),
          outputSchema: z.object({}),
          consequence: undefined as never,
          retry: "safe",
        },
        async () => ({}),
      ),
    ).toThrow(/missing consequence metadata/);

    expect(() =>
      registerVibeEasyTool(
        server,
        runner,
        {
          name: "test.tool",
          scope: "projects:read",
          description: "test",
          inputSchema: z.object({}),
          outputSchema: z.object({}),
          consequence: "READ",
          retry: undefined as never,
        },
        async () => ({}),
      ),
    ).toThrow(/missing retry guidance metadata/);
  });

  it("truthfully derives annotations according to consequence and retry class", () => {
    const read = deriveToolAnnotations("READ", "safe");
    expect(read).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    });

    const devWrite = deriveToolAnnotations("DEVELOPMENT_WRITE", "safe");
    expect(devWrite).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    });

    const durableWrite = deriveToolAnnotations(
      "DURABLE_DEVELOPMENT_WRITE",
      "durable_intent",
    );
    expect(durableWrite).toEqual({
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    });

    const destructive = deriveToolAnnotations("LIFECYCLE_DESTRUCTIVE", "safe");
    expect(destructive).toEqual({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
  });
});

it.each([
  { ...workspaceStatusFixture("ready"), guidance: "Project source is active" },
  { ...workspaceStatusFixture("cold"), guidance: "Use workspace.ensure when" },
  {
    ...workspaceStatusFixture("ready", "running"),
    guidance: "finite local Playwright",
  },
  {
    ...workspaceStatusFixture("ready", "unknown"),
    guidance: "Process observation is incomplete",
  },
])(
  "presents actionable local source/process evidence ($development_process.status)",
  async ({ guidance, ...state }) => {
    const { server, tools } = fakeServer();
    const ide = { state: vi.fn(async () => state) };
    registerIdeMcpTools(
      server,
      ide as never,
      { userId: "user" },
      passthroughRunner([]),
    );
    const result = (await tools
      .get("workspace.status")
      ?.handler({ project_id: observationProjectId } as never)) as {
      content: Array<{ text: string }>;
      structuredContent: unknown;
    };
    expect(result.structuredContent).toEqual(state);
    const text = result.content[0]?.text;
    expect(text).toContain(
      `development_process: ${state.development_process.status}`,
    );
    expect(text).toContain(guidance);
    expect(text).not.toMatch(/preview:|preview_start|https:\/\//);
    expect(ide.state).toHaveBeenCalledOnce();
  },
);

describe("450 MCP correlation through failed sinks", () => {
  it.each(["console", "defect", "both", "async_defect"])(
    "450-B/C preserves public failure and dedupe when %s fails",
    async (failure) => {
      const sink = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
      if (failure === "console" || failure === "both")
        sink.error.mockImplementation(() => {
          throw Error("console unavailable");
        });
      if (failure === "both")
        sink.warn.mockImplementation(() => {
          throw Error("fallback unavailable");
        });
      const defect = vi.fn(() => {
        if (failure === "defect" || failure === "both")
          throw Error("defect unavailable");
        if (failure === "async_defect")
          return Promise.reject(Error("defect unavailable"));
      });
      const telemetry = new Telemetry(
        {
          service: "platform",
          environment: "test",
          release: "test",
          trace_id: "trace_450",
          request_id: "req_450",
        },
        { operation_id: "op_450" },
        sink,
        undefined,
        defect,
      );
      const run = createMcpToolRunner(new Set(["workspace:read"]), telemetry);
      const error = new VibeEasyError("workspace.unavailable", {
        cause: new Error("provider socket refused password=canary"),
        diagnostic: { phase: "workspace.read" },
      });
      const fail = async () => {
        throw error;
      };
      const first = await run("workspace:read", fail);
      const second = await run("workspace:read", fail);
      await Promise.resolve();
      expect(first).toEqual(second);
      expect(first).toMatchObject({ isError: true });
      const content = first.content[0];
      if (content?.type !== "text") throw Error("Missing MCP error text");
      const body = JSON.parse(content.text);
      expect(body).toMatchObject({
        error_id: expect.any(String),
        code: "workspace.unavailable",
        retry: "backoff",
        request_id: "req_450",
        operation_id: "op_450",
      });
      expect(content.text).toContain("provider socket refused");
      expect(content.text).not.toContain("canary");
      expect(error.cause).toMatchObject({
        message: "provider socket refused password=canary",
      });
      expect(sink.error).toHaveBeenCalledOnce();
      expect(defect).toHaveBeenCalledOnce();
      expect(telemetry.captureReceipt(error)).toMatchObject({
        error_id: body.error_id,
        console:
          failure === "console" || failure === "both"
            ? "sink_failed"
            : "emitted",
      });
      if (failure === "defect" || failure === "async_defect") {
        expect(sink.error.mock.calls[0]?.[0]).toMatchObject({
          error_id: body.error_id,
          "exception.cause_message":
            "provider socket refused password=[REDACTED]",
        });
        expect(sink.warn).toHaveBeenCalledWith(
          expect.objectContaining({
            event: "telemetry.delivery_failed",
            error_id: body.error_id,
            sink: "defect_sink",
          }),
        );
      }
    },
  );
});
