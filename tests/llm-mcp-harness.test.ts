import { describe, expect, it, vi } from "vitest";
import {
  functionsFromDiscovery,
  runAgent,
  toolResult,
} from "./llm-mcp/agent.js";
import { parseChat, verifyCalls } from "./llm-mcp/assertions.js";
import { CONTEXT_LENGTH, MAX_RESPONSE_BYTES } from "./llm-mcp/config.js";
import {
  boundedJson,
  LmStudioLifecycle,
  lmRequest,
} from "./llm-mcp/lm-studio.js";

const completion = (calls: unknown[] = []) => ({
  choices: [
    {
      message: {
        role: "assistant",
        content: null,
        ...(calls.length ? { tool_calls: calls } : {}),
      },
      finish_reason: calls.length ? "tool_calls" : "stop",
    },
  ],
});
const tool = {
  name: "projects.list",
  description: "Actual discovery description",
  inputSchema: {
    type: "object" as const,
    properties: { limit: { type: "number" } },
  },
};
const call = {
  id: "call_1",
  type: "function",
  function: { name: "projects_list", arguments: "{}" },
};

describe("local model bridge evidence, bounds and privacy", () => {
  it("derives descriptions/schemas and rejects ambiguous aliases", () => {
    const discovered = functionsFromDiscovery([tool]);
    expect(discovered.functions[0]?.function.parameters).toBe(tool.inputSchema);
    expect(discovered.functions[0]?.function.description).toBe(
      tool.description,
    );
    expect(discovered.aliases.get("projects_list")).toBe("projects.list");
    expect(() =>
      functionsFromDiscovery([tool, { ...tool, name: "projects_list" }]),
    ).toThrow("ambiguous");
  });
  it("rejects malformed completion shapes, token exhaustion, and invented arguments without printing values", () => {
    expect(() => parseChat({ choices: [{ message: "SECRET" }] })).toThrow(
      "values suppressed",
    );
    expect(() =>
      parseChat({
        choices: [
          {
            message: { role: "assistant", content: "SECRET" },
            finish_reason: "length",
          },
        ],
      }),
    ).toThrow("token budget");
    expect(() =>
      verifyCalls(
        [
          {
            tool: "projects.list",
            arguments: { workspace_id: "SECRET" },
            output: "",
            turn: 0,
          },
        ],
        ["projects.list"],
        [{ name: "projects.list", arguments: {}, result: {} }],
      ),
    ).toThrow("invented fields");
  });
  it("feeds the exact assistant call and one real result into the next turn, without corrective hints", async () => {
    const client = {
      callTool: vi.fn(
        async (_params: {
          name: string;
          arguments?: Record<string, unknown>;
        }) => ({
          content: [{ type: "text" as const, text: "duplicate text" }],
          structuredContent: { projects: [] },
        }),
      ),
    };
    const bodies: unknown[] = [];
    const request = vi.fn(async (_port, _token, _path, body) => {
      bodies.push(structuredClone(body));
      return bodies.length === 1 ? completion([call]) : completion();
    });
    const result = await runAgent(
      { model: "local", port: 1234, input: "Synthetic", tools: [tool], client },
      request,
    );
    expect(client.callTool.mock.calls[0]?.[0]).toEqual({
      name: "projects.list",
      arguments: {},
    });
    expect(result.calls).toHaveLength(1);
    expect(bodies[1]).toMatchObject({
      messages: [
        { role: "user", content: "Synthetic" },
        { role: "assistant", content: null, tool_calls: [call] },
        {
          role: "tool",
          tool_call_id: "call_1",
          content: '{"content":{"projects":[]}}',
        },
      ],
      store: false,
    });
    expect(JSON.stringify(bodies)).not.toContain("duplicate text");
    expect(
      toolResult({
        isError: true,
        content: [{ type: "text", text: "canonical denial" }],
      }),
    ).toContain("canonical denial");
  });
  it("rejects unknown aliases and invalid JSON before any execution, and does not repeat an uncertain MCP call", async () => {
    const client = {
      callTool: vi.fn(async () => {
        throw new Error("SECRET");
      }),
    };
    for (const changed of [
      { ...call, function: { ...call.function, name: "unknown" } },
      { ...call, function: { ...call.function, arguments: "SECRET" } },
    ]) {
      await expect(
        runAgent(
          {
            model: "local",
            port: 1234,
            input: "Synthetic",
            tools: [tool],
            client,
          },
          async () => completion([changed]),
        ),
      ).rejects.toThrow();
    }
    expect(client.callTool).not.toHaveBeenCalled();
    const request = vi.fn(async () => completion([call]));
    await expect(
      runAgent(
        {
          model: "local",
          port: 1234,
          input: "Synthetic",
          tools: [tool],
          client,
        },
        request,
      ),
    ).rejects.toThrow("no retry");
    expect(client.callTool).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("enforces a call budget before executing an over-budget batch", async () => {
    const client = { callTool: vi.fn(async () => ({ content: [] })) };
    await expect(
      runAgent(
        {
          model: "local",
          port: 1234,
          input: "Synthetic",
          tools: [tool],
          client,
        },
        async () =>
          completion(
            Array.from({ length: 9 }, (_, i) => ({ ...call, id: `call_${i}` })),
          ),
      ),
    ).rejects.toThrow("budget");
    expect(client.callTool).not.toHaveBeenCalled();
  });
  it("uses the custom-tool endpoint and suppresses auth errors without retry", async () => {
    const fetcher = vi.fn(
      async (_url: string | URL | Request) =>
        new Response("SECRET", { status: 401 }),
    );
    await expect(
      lmRequest(1234, "PRIVATE", "chat/completions", {}, fetcher),
    ).rejects.toThrow("LM_API_TOKEN");
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:1234/v1/chat/completions",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("bounds response bytes while reading and cancels oversized output", async () => {
    const cancel = vi.fn();
    const response = new Response(
      new ReadableStream({
        pull(controller) {
          controller.enqueue(new Uint8Array(MAX_RESPONSE_BYTES));
        },
        cancel,
      }),
    );
    await expect(boundedJson(response)).rejects.toThrow("byte budget");
    expect(cancel).toHaveBeenCalled();
  });
});

function lifecycleFixture(existing: boolean, installed = true) {
  let daemonRunning = existing;
  let serverRunning = existing;
  let instance = existing ? "developer-model" : "";
  const cli = vi.fn(async (args: string[]) => {
    if (args[0] === "--version") return "0.4.4";
    if (args[0] === "daemon" && args[1] === "status")
      return JSON.stringify({
        status: daemonRunning ? "running" : "not-running",
        pid: 123,
      });
    if (args[0] === "daemon" && args[1] === "up") {
      daemonRunning = true;
      return `Waking up LM Studio service...\n${JSON.stringify({ status: "running", pid: 123 })}\n`;
    }
    if (args[0] === "server" && args[1] === "status")
      return JSON.stringify({ running: serverRunning, port: 1234 });
    if (args[0] === "server" && args[1] === "start") serverRunning = true;
    if (args[0] === "load" && !args.includes("--estimate-only"))
      instance = args[args.indexOf("--identifier") + 1] ?? "";
    if (args[0] === "unload") instance = "";
    return "";
  });
  const request = vi.fn(async () => ({
    models: installed
      ? [
          {
            type: "llm",
            key: "qwen/test",
            loaded_instances: instance
              ? [{ id: instance, config: { context_length: CONTEXT_LENGTH } }]
              : [],
          },
        ]
      : [],
  }));
  return { cli, request, lifecycle: new LmStudioLifecycle(cli, request) };
}

describe("LM Studio resource ownership", () => {
  it("does not stop a server or daemon whose recorded identity changed", async () => {
    const state = lifecycleFixture(false);
    let changed = false;
    const cli = vi.fn(async (args: string[]) => {
      if (changed && args[0] === "daemon" && args[1] === "status")
        return JSON.stringify({ status: "running", pid: 456 });
      if (changed && args[0] === "server" && args[1] === "status")
        return JSON.stringify({ running: true, port: 2345 });
      return state.cli(args);
    });
    const lifecycle = new LmStudioLifecycle(cli, state.request);
    await lifecycle.start("qwen/test");
    changed = true;
    await lifecycle.close();
    expect(
      cli.mock.calls.some(([args]) => args[1] === "stop" || args[1] === "down"),
    ).toBe(false);
  });
  it("restarts only an owned server and preserves a developer-owned server", async () => {
    const developer = lifecycleFixture(true);
    await developer.lifecycle.start("qwen/test");
    expect(await developer.lifecycle.restartOwnedServer()).toBe(false);
    expect(developer.cli.mock.calls.some(([args]) => args[1] === "stop")).toBe(
      false,
    );
    const owned = lifecycleFixture(false);
    await owned.lifecycle.start("qwen/test");
    expect(await owned.lifecycle.restartOwnedServer()).toBe(true);
    await owned.lifecycle.close();
    expect(
      owned.cli.mock.calls.filter(([args]) => args[1] === "stop"),
    ).toHaveLength(2);
  });
  it("reuses developer state and never unloads/stops it", async () => {
    const { lifecycle, cli } = lifecycleFixture(true);
    await lifecycle.start("qwen/test");
    await lifecycle.close();
    expect(cli.mock.calls.map(([args]) => args.slice(0, 2))).toEqual([
      ["--version"],
      ["daemon", "status"],
      ["server", "status"],
    ]);
  });
  it("cleans only its unique model instance, server and daemon in reverse acquisition order", async () => {
    const { lifecycle, cli } = lifecycleFixture(false);
    await lifecycle.start("qwen/test");
    const id = lifecycle.model;
    await lifecycle.close();
    await lifecycle.close();
    expect(
      cli.mock.calls.some(([args]) => args[0] === "unload" && args[1] === id),
    ).toBe(true);
    expect(
      cli.mock.calls
        .filter(([args]) => args[1] === "stop" || args[1] === "down")
        .map(([args]) => args),
    ).toEqual([
      ["server", "stop"],
      ["daemon", "down"],
    ]);
    expect(cli.mock.calls.some(([args]) => args.includes("--all"))).toBe(false);
  });
  it("reconciles a load that succeeded before the CLI response was lost without loading twice", async () => {
    const state = lifecycleFixture(false);
    const cli = vi.fn(async (args: string[]) => {
      const output = await state.cli(args);
      if (args[0] === "load" && !args.includes("--estimate-only"))
        throw new Error("Unknown load outcome");
      return output;
    });
    const lifecycle = new LmStudioLifecycle(cli, state.request);
    await expect(lifecycle.start("qwen/test")).rejects.toThrow(
      "Model load failed or outcome unknown",
    );
    await lifecycle.close();
    expect(
      cli.mock.calls.filter(
        ([args]) => args[0] === "load" && !args.includes("--estimate-only"),
      ),
    ).toHaveLength(1);
    expect(
      cli.mock.calls.filter(([args]) => args[0] === "unload"),
    ).toHaveLength(1);
  });
  it("missing model fails with manual download guidance and cleans partial resources", async () => {
    const { lifecycle, cli } = lifecycleFixture(false, false);
    await expect(lifecycle.start("qwen/test")).rejects.toThrow(
      "lms get qwen/test",
    );
    await lifecycle.close();
    expect(
      cli.mock.calls.some(([args]) => args[0] === "get" || args[0] === "load"),
    ).toBe(false);
    expect(cli.mock.calls.some(([args]) => args[1] === "down")).toBe(true);
  });
});
