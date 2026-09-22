import { describe, expect, it, vi } from "vitest";
import { registerAppsMcpTools } from "../src/apps/mcp.js";
import { registerIdeMcpTools } from "../src/ide/mcp.js";
import { createMcpToolRunner, type McpToolRunner } from "../src/mcp/runner.js";

interface RegisteredTool {
  config: {
    description?: string;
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
    registerTool(name: string, config: RegisteredTool["config"], handler: RegisteredTool["handler"]) {
      tools.set(name, { config, handler });
    },
  };
  return { server: server as never, tools };
}

function passthroughRunner(calls: string[]): McpToolRunner {
  return async (scope, action) => {
    calls.push(scope);
    const value = await action();
    return {
      content: [{ type: "text", text: JSON.stringify(value) }],
      structuredContent: value,
    };
  };
}

describe("MCP domain adapters", () => {
  it("registers the complete apps and workspace surface with the expected scopes", async () => {
    const { server, tools } = fakeServer();
    const scopes: string[] = [];
    const run = passthroughRunner(scopes);
    const actor = { userId: "user-1" };

    const apps = {
      list: vi.fn().mockResolvedValue([]),
      get: vi.fn().mockResolvedValue({ app_id: "app_1" }),
      create: vi.fn().mockResolvedValue({ app_id: "app_1" }),
    } as never;
    const ide = {
      state: vi.fn().mockResolvedValue({ workspace: { status: "ready" } }),
      ensure: vi.fn().mockResolvedValue({
        workspace: { status: "ready" },
        preview_url: "https://sandbox.vibeeasy.dev/s/token/",
      }),
      readFile: vi.fn().mockResolvedValue(new TextEncoder().encode("hello")),
      writeFile: vi.fn().mockResolvedValue(undefined),
      listFiles: vi.fn().mockResolvedValue([{ path: "src", is_dir: true, size: 0 }]),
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
          cwd: "/workspace/app",
        },
      ]),
      checkpoint: vi.fn().mockResolvedValue({
        commit_sha: "a".repeat(40),
        branch: "vibeeasy/dev",
      }),
    } as never;

    registerAppsMcpTools(server, apps, actor, run);
    registerIdeMcpTools(server, ide, actor, run);

    expect([...tools.keys()].sort()).toEqual(
      [
        "apps.create",
        "apps.inspect",
        "apps.list",
        "workspace.checkpoint",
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

    await tools.get("apps.list")?.handler({ workspace_id: "wsp_1" } as never);
    await tools.get("apps.inspect")?.handler({ app_id: "app_1" } as never);
    await tools
      .get("apps.create")
      ?.handler({ workspace_id: "wsp_1", name: "Demo", idempotency_key: "key" } as never);
    await tools.get("workspace.status")?.handler({ app_id: "app_1" } as never);
    await tools.get("workspace.ensure")?.handler({ app_id: "app_1" } as never);
    await tools.get("workspace.read")?.handler({ app_id: "app_1", path: "src/a.ts" } as never);
    await tools
      .get("workspace.write")
      ?.handler({ app_id: "app_1", path: "src/a.ts", content: "next" } as never);
    await tools.get("workspace.list")?.handler({ app_id: "app_1", path: "src" } as never);
    await tools
      .get("workspace.exec")
      ?.handler({ app_id: "app_1", argv: ["pnpm", "test"] } as never);
    await tools.get("workspace.logs")?.handler({ app_id: "app_1" } as never);
    await tools.get("workspace.processes")?.handler({ app_id: "app_1" } as never);
    await tools
      .get("workspace.checkpoint")
      ?.handler({ app_id: "app_1", message: "save" } as never);

    expect(scopes).toEqual([
      "apps:read",
      "apps:read",
      "apps:write",
      "workspace:read",
      "workspace:write",
      "workspace:read",
      "workspace:write",
      "workspace:read",
      "workspace:exec",
      "workspace:read",
      "workspace:read",
      "workspace:write",
    ]);
    expect(ide.writeFile).toHaveBeenCalledWith(
      actor,
      "app_1",
      "src/a.ts",
      new TextEncoder().encode("next"),
    );
  });

  it("keeps provider identities out of MCP workspace results", async () => {
    const { server, tools } = fakeServer();
    const actor = { userId: "user-1" };
    const run = passthroughRunner([]);
    const ide = {
      logs: vi.fn().mockResolvedValue({
        process_id: "secret-runtime-id",
        stdout: "log",
        stderr: "",
        truncated: false,
        status: "running",
      }),
      processes: vi.fn().mockResolvedValue([
        {
          id: "secret-runtime-id",
          pid: 999,
          state: "running",
          command: ["pnpm", "dev"],
          cwd: "/workspace/app",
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
      ?.handler({ app_id: "app_1" } as never)) as { structuredContent: unknown };
    const processes = (await tools
      .get("workspace.processes")
      ?.handler({ app_id: "app_1" } as never)) as { structuredContent: unknown };
    const checkpoint = (await tools
      .get("workspace.checkpoint")
      ?.handler({ app_id: "app_1" } as never)) as { structuredContent: unknown };

    expect(logs.structuredContent).toEqual({
      stdout: "log",
      stderr: "",
      truncated: false,
      status: "running",
    });
    expect(processes.structuredContent).toEqual({
      processes: [
        { state: "running", command: ["pnpm", "dev"], cwd: "/workspace/app" },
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

    registerIdeMcpTools(server, ide, { userId: "user-1" }, passthroughRunner([]));
    const response = (await tools
      .get("workspace.exec")
      ?.handler({ app_id: "app_1", argv: ["sleep", "60"] } as never)) as {
      structuredContent: unknown;
    };

    expect(response.structuredContent).toEqual(result);
    expect(tools.get("workspace.exec")?.config.annotations?.idempotentHint).toBe(false);
    expect(tools.get("workspace.exec")?.config.description).toContain("not exactly-once");
  });
});

describe("MCP tool runner", () => {
  it("returns structured content for successful tools", async () => {
    const runner = createMcpToolRunner(new Set(["workspace:read"]), {
      capture: vi.fn(),
    } as never);
    const result = await runner("workspace:read", async () => ({ status: "ready" }));

    expect(result).toMatchObject({
      structuredContent: { status: "ready" },
      content: [{ type: "text", text: '{"status":"ready"}' }],
    });
  });

  it("rejects a missing scope before invoking the action", async () => {
    const action = vi.fn();
    const runner = createMcpToolRunner(new Set(), { capture: vi.fn() } as never);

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
