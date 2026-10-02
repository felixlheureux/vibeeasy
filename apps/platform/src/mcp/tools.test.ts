import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { VibeEasyError } from "../errors.js";
import { registerIdeMcpTools } from "../ide/mcp.js";
import { registerProjectsMcpTools } from "../projects/mcp.js";
import { deriveToolAnnotations, registerVibeEasyTool } from "./registry.js";
import { createMcpToolRunner, type McpToolRunner } from "./runner.js";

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

  it("exposes the complete tool surface with outputSchema through the MCP HTTP handler", async () => {
    const sampleProject = {
      id: "prj_1",
      object: "project" as const,
      name: "Project 1",
      slug: "project-1",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      last_activity_at: "2026-01-01T00:00:00.000Z",
    };
    const projects = {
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
      get: vi.fn(),
      create: vi.fn(),
    };
    const ide = {
      state: vi.fn().mockResolvedValue({ workspace: { status: "cold" } }),
      ensure: vi.fn(),
      readText: vi.fn().mockResolvedValue({
        path: "src/a.ts",
        start_line: 1,
        end_line: 1,
        total_lines: 1,
        truncated: false,
        content: "hello",
      }),
    };
    const runner = createMcpToolRunner(
      new Set(["projects:read", "workspace:read"]),
      {
        capture: vi.fn().mockReturnValue("err_test"),
      } as never,
    );
    const handler = createMcpHandler(
      () => {
        const server = new McpServer({
          name: "vibeeasy-test",
          version: "0.1.0",
        });
        registerProjectsMcpTools(
          server,
          projects as never,
          { userId: "user-1" },
          runner,
        );
        registerIdeMcpTools(server, ide as never, { userId: "user-1" }, runner);
        return server;
      },
      { legacy: "reject", responseMode: "json" },
    );
    async function request(method: string, params?: Record<string, unknown>) {
      const response = await handler.fetch(
        new Request("http://localhost/mcp", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "MCP-Protocol-Version": "2026-07-28",
            "MCP-Method": method,
            ...(typeof params?.name === "string"
              ? { "MCP-Name": params.name }
              : {}),
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method,
            params: {
              ...params,
              _meta: {
                "io.modelcontextprotocol/protocolVersion": "2026-07-28",
                "io.modelcontextprotocol/clientCapabilities": {},
              },
            },
          }),
        }),
      );
      const body = (await response.json()) as {
        result: {
          tools: {
            name: string;
            outputSchema?: unknown;
            annotations: { idempotentHint?: boolean };
          }[];
          structuredContent?: unknown;
          content?: { type: string; text: string }[];
          isError?: boolean;
          error?: unknown;
        };
      };
      expect(response.status, JSON.stringify(body)).toBe(200);
      return body.result;
    }

    const listed = await request("tools/list");
    expect(
      listed.tools.map((tool: { name: string }) => tool.name).sort(),
    ).toEqual([
      "code.definition",
      "code.diagnostics",
      "code.outline",
      "code.references",
      "projects.archive",
      "projects.create",
      "projects.inspect",
      "projects.list",
      "projects.rename",
      "projects.reopen",
      "projects.search",
      "workspace.checkpoint",
      "workspace.edit",
      "workspace.ensure",
      "workspace.exec",
      "workspace.list",
      "workspace.logs",
      "workspace.processes",
      "workspace.read",
      "workspace.status",
      "workspace.write",
    ]);

    // Verify all tools advertise outputSchema
    for (const tool of listed.tools) {
      expect(tool.outputSchema).toBeDefined();
    }

    expect(
      listed.tools.find(
        (tool: { name: string }) => tool.name === "workspace.exec",
      )?.annotations.idempotentHint,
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
      { type: "text", text: "Found 1 project(s): Project 1 (prj_1)" },
    ]);
    expect(projects.list).toHaveBeenCalledWith(
      { userId: "user-1" },
      { cursor: undefined, limit: undefined, includeArchived: undefined },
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
    expect(JSON.parse(String(failedList.content?.[0]?.text))).toMatchObject({
      code: "auth.required",
    });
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
      { type: "text", text: "Found 1 project(s): Project 1 (prj_1)" },
    ]);
    expect(projects.search).toHaveBeenCalledWith(
      { userId: "user-1" },
      {
        query: "Project 1",
        cursor: undefined,
        limit: undefined,
        includeArchived: undefined,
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
      { type: "text", text: "Read src/a.ts (lines 1-1 of 1)" },
    ]);

    const denied = await request("tools/call", {
      name: "workspace.ensure",
      arguments: { project_id: "prj_1" },
    });
    expect(denied.isError).toBe(true);
    expect(ide.ensure).not.toHaveBeenCalled();
  });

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
      archive: vi.fn().mockResolvedValue({ id: "prj_1", name: "Archived" }),
      reopen: vi.fn().mockResolvedValue({ id: "prj_1", name: "Reopened" }),
    };
    const ide = {
      state: vi.fn().mockResolvedValue({ workspace: { status: "ready" } }),
      ensure: vi.fn().mockResolvedValue({
        workspace: { status: "ready" },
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
        exit_code: 0,
        stdout: "ok",
        stderr: "",
        timed_out: false,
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
      processes: vi.fn().mockResolvedValue([
        {
          id: "internal-process",
          pid: 123,
          state: "running",
          command: ["pnpm", "dev"],
          cwd: "/workspace/project",
        },
      ]),
      checkpoint: vi.fn().mockResolvedValue({
        commit_sha: "a".repeat(40),
        branch: "vibeeasy/dev",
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
        "projects.archive",
        "projects.create",
        "projects.inspect",
        "projects.list",
        "projects.rename",
        "projects.reopen",
        "projects.search",
        "workspace.checkpoint",
        "workspace.edit",
        "workspace.ensure",
        "workspace.exec",
        "workspace.list",
        "workspace.logs",
        "workspace.processes",
        "workspace.read",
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
    await tools.get("projects.create")?.handler({
      name: "Demo",
    } as never);
    expect(projects.create).toHaveBeenCalledWith(expect.anything(), {
      name: "Demo",
    });
    await tools.get("projects.rename")?.handler({
      project_id: "prj_1",
      name: "Renamed",
    } as never);
    expect(projects.rename).toHaveBeenCalledWith(expect.anything(), "prj_1", {
      name: "Renamed",
    });
    await tools.get("projects.archive")?.handler({
      project_id: "prj_1",
    } as never);
    expect(projects.archive).toHaveBeenCalledWith(expect.anything(), "prj_1");
    await tools.get("projects.reopen")?.handler({
      project_id: "prj_1",
    } as never);
    expect(projects.reopen).toHaveBeenCalledWith(expect.anything(), "prj_1");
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
      "projects:write",
      "projects:write",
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
      processes: vi.fn().mockResolvedValue([
        {
          state: "running",
          command: ["pnpm", "dev"],
          cwd: "/workspace/project",
        },
      ]),
      checkpoint: vi.fn().mockResolvedValue({
        commit_sha: "a".repeat(40),
        branch: "vibeeasy/dev",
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
    expect(checkpoint.structuredContent).toEqual({ checkpointed: true });
  });

  it("preserves unknown exec outcomes and marks exec non-idempotent", async () => {
    const { server, tools } = fakeServer();
    const result = {
      exit_code: -1,
      stdout: "",
      stderr: "Command timed out",
      timed_out: true,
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
    };

    expect(response.structuredContent).toEqual(result);
    expect(
      tools.get("workspace.exec")?.config.annotations?.idempotentHint,
    ).toBe(false);
    expect(tools.get("workspace.exec")?.config.description).toContain(
      "not exactly-once",
    );
  });

  it("formats compact text summaries without duplicating full stdout, stderr, or file content", async () => {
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
        exit_code: 0,
        stdout: "very verbose build output line 1\nline 2\nline 3...",
        stderr: "",
        timed_out: false,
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
    expect(read.content[0]?.text).toBe(
      "Read src/big.ts (lines 1-50 of 100) [truncated]",
    );
    expect(read.content[0]?.text).not.toContain("huge file content");

    const exec = (await tools
      .get("workspace.exec")
      ?.handler({ project_id: "prj_1", argv: ["pnpm", "build"] } as never)) as {
      content: { type: string; text: string }[];
      structuredContent: unknown;
    };
    expect(exec.content[0]?.text).toBe(
      "Command exited with code 0 (completed).",
    );
    expect(exec.content[0]?.text).not.toContain("very verbose build output");

    const logs = (await tools
      .get("workspace.logs")
      ?.handler({ project_id: "prj_1" } as never)) as {
      content: { type: string; text: string }[];
      structuredContent: unknown;
    };
    expect(logs.content[0]?.text).toBe("Process logs (running) [truncated].");
    expect(logs.content[0]?.text).not.toContain("streaming server logs");
  });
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
