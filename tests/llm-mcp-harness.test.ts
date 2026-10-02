import { describe, expect, it, vi } from "vitest";
import { parseChat, verifyCalls } from "./llm-mcp/assertions.js";
import { CONTEXT_LENGTH, MAX_RESPONSE_BYTES } from "./llm-mcp/config.js";
import {
  boundedJson,
  chatBody,
  LmStudioLifecycle,
  lmRequest,
} from "./llm-mcp/lm-studio.js";

describe("local model acceptance evidence and privacy", () => {
  const call = {
    type: "tool_call",
    tool: "projects.list",
    arguments: {},
    output: "synthetic output",
    provider_info: { type: "ephemeral_mcp", server_label: "vibeeasy-test" },
  };
  it("rejects invented/invalid calls and unknown response variants without exposing values", () => {
    expect(() =>
      parseChat({ output: [{ type: "unknown", content: "SECRET" }] }),
    ).toThrow("values suppressed");
    expect(() =>
      parseChat({
        model_instance_id: "local",
        output: [
          {
            type: "invalid_tool_call",
            metadata: { type: "invalid_arguments", tool_name: "projects.list" },
          },
        ],
      }),
    ).toThrow("invalid_tool_call");
    expect(() =>
      verifyCalls(
        { model_instance_id: "local", output: [call] },
        ["projects.list"],
        [],
      ),
    ).toThrow("disagrees");
    const invented = { ...call, arguments: { workspace_id: "invented" } };
    expect(() =>
      verifyCalls(
        { model_instance_id: "local", output: [invented] },
        ["projects.list"],
        [{ name: "projects.list", arguments: invented.arguments, result: {} }],
      ),
    ).toThrow("invented fields");
  });
  it("keeps MCP credentials memory-only and suppresses server auth errors", async () => {
    const body = chatBody(
      "local",
      "http://127.0.0.1:1/mcp",
      "SENSITIVE",
      "Synthetic prompt",
      ["projects.list"],
    );
    expect(body.store).toBe(false);
    expect(body.integrations[0]?.headers.Authorization).toBe(
      "Bearer SENSITIVE",
    );
    const fetcher = vi.fn(
      async () => new Response("SENSITIVE", { status: 401 }),
    );
    await expect(
      lmRequest(1234, "PRIVATE", "chat", body, fetcher),
    ).rejects.toThrow("LM_API_TOKEN");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("bounds response bytes while reading and cancels before collecting oversized output", async () => {
    const cancel = vi.fn();
    let pulls = 0;
    const response = new Response(
      new ReadableStream({
        pull(controller) {
          pulls++;
          controller.enqueue(new Uint8Array(MAX_RESPONSE_BYTES));
        },
        cancel,
      }),
    );
    await expect(boundedJson(response)).rejects.toThrow("byte budget");
    expect(cancel).toHaveBeenCalled();
    expect(pulls).toBeLessThanOrEqual(3);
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
