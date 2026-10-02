import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import {
  functionsFromDiscovery,
  runAgent,
  toolResult,
} from "./llm-mcp/agent.js";
import { parseChat, verifyCalls } from "./llm-mcp/assertions.js";
import { cliOptions, MAX_RESPONSE_BYTES } from "./llm-mcp/config.js";
import {
  boundedJson,
  inferenceRequest,
  LlamaCppLifecycle,
  preflightModel,
  serverArgs,
  serverVersion,
} from "./llm-mcp/llama-cpp.js";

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
    const request = vi.fn(async (_port, body) => {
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
    await expect(inferenceRequest(1234, {}, fetcher)).rejects.toThrow(
      "HTTP 401",
    );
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

function ownedFixture(fetcher: typeof fetch, graceful = true, startupMs = 500) {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn((signal: string) => {
      if (graceful || signal === "SIGKILL") child.emit("exit", 0);
      return true;
    }),
  });
  const spawn = vi.fn((args: string[]) => {
    // The owned child reports its own successful bind, independent of health.
    queueMicrotask(() =>
      child.stderr.write(
        `listening on http://127.0.0.1:${args[args.indexOf("--port") + 1]}\n`,
      ),
    );
    return child as unknown as ChildProcess;
  });
  const version = vi.fn(async () => "test-version");
  const lifecycle = new LlamaCppLifecycle({
    spawn,
    version,
    fetch: fetcher,
    startupMs,
    shutdownMs: 10,
  });
  return { child, spawn, version, lifecycle };
}
async function modelFixture(action: (path: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "vibeeasy-llama-test-"));
  try {
    const path = join(dir, "model.gguf");
    await writeFile(path, "synthetic model");
    await action(path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
describe("llama.cpp owned child lifecycle", () => {
  it("requires explicit model setup and rejects non-files before spawning", async () => {
    expect(() => cliOptions([], {})).toThrow("MODEL_PATH");
    expect(
      cliOptions(["--", "--model-path", "/tmp/model.gguf"], {}),
    ).toMatchObject({ modelPath: "/tmp/model.gguf" });
    const state = ownedFixture(vi.fn());
    await expect(
      state.lifecycle.start("/missing-vibeeasy-model.gguf"),
    ).rejects.toThrow("missing");
    await expect(preflightModel(tmpdir())).rejects.toThrow("regular");
    await expect(preflightModel("package.json")).rejects.toThrow("gitignored");
    expect(state.spawn).not.toHaveBeenCalled();
    expect(state.version).not.toHaveBeenCalled();
    await expect(
      state.lifecycle.start("/missing-vibeeasy-model.gguf"),
    ).rejects.toThrow("already acquired");
  });
  it("fails a missing executable with manual setup guidance without needing model inference", async () => {
    vi.stubEnv("PATH", tmpdir());
    try {
      await expect(serverVersion()).rejects.toThrow("brew install llama.cpp");
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("rejects healthy foreign listeners and cleans its unbound child", async () => {
    await modelFixture(async (path) => {
      const child = Object.assign(new EventEmitter(), {
        stderr: new PassThrough(),
        stdout: new PassThrough(),
        kill: vi.fn(() => {
          child.emit("exit", 0);
          return true;
        }),
      });
      const runtime = new LlamaCppLifecycle({
        spawn: () => child as unknown as ChildProcess,
        version: async () => "test",
        fetch: vi.fn(async () => Response.json({ status: "ok" })),
        startupMs: 20,
        shutdownMs: 10,
      });
      await expect(runtime.start(path)).rejects.toThrow("readiness deadline");
      expect(child.kill.mock.calls).toHaveLength(1);
    });
  });
  it("polls 503 until ready and releases only its exact child once", async () => {
    await modelFixture(async (path) => {
      const health = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response("loading", { status: 503 }))
        .mockImplementation(async () => Response.json({ status: "ok" }));
      const state = ownedFixture(health);
      const observed = await state.lifecycle.start(path);
      expect(observed).toMatchObject({
        version: "test-version",
        model: "model.gguf",
      });
      expect(observed.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(health).toHaveBeenCalledTimes(2);
      expect(state.spawn.mock.calls[0]).toEqual([
        serverArgs(await realpath(path), state.lifecycle.port),
      ]);
      expect(health.mock.calls[0]?.[0]).toBe(
        `http://127.0.0.1:${state.lifecycle.port}/health`,
      );
      await state.lifecycle.close();
      await state.lifecycle.close();
      expect(state.child.kill.mock.calls).toEqual([["SIGTERM"]]);
    });
  });
  it("cleans startup timeout, process exit, invalid readiness and interruption without restart", async () => {
    await modelFixture(async (path) => {
      for (const mode of [
        "timeout",
        "exit",
        "invalid",
        "interrupted",
      ] as const) {
        const abort = new AbortController();
        const state = ownedFixture(
          vi.fn(async () => {
            state.child.stderr.write("SECRET /private/home/model.gguf");
            if (mode === "exit") state.child.emit("exit", 1);
            if (mode === "interrupted") abort.abort();
            return Response.json(
              { status: "wrong" },
              { status: mode === "invalid" ? 200 : 503 },
            );
          }),
          true,
          20,
        );
        await expect(state.lifecycle.start(path, abort.signal)).rejects.toThrow(
          "values suppressed",
        );
        expect(state.spawn).toHaveBeenCalledTimes(1);
        expect(state.child.kill.mock.calls).toEqual(
          mode === "exit" ? [] : [["SIGTERM"]],
        );
      }
    });
  });
  it("escalates only its owned unresponsive child and accepts structured second-turn probe", async () => {
    await modelFixture(async (path) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ status: "ok" }))
        .mockResolvedValueOnce(
          Response.json(
            completion([
              {
                ...call,
                function: { name: "echo_value", arguments: '{"value":7}' },
              },
            ]),
          ),
        )
        .mockResolvedValueOnce(Response.json(completion()));
      const state = ownedFixture(fetcher, false);
      await state.lifecycle.start(path);
      await state.lifecycle.probe();
      await state.lifecycle.close();
      expect(state.child.kill.mock.calls).toEqual([["SIGTERM"], ["SIGKILL"]]);
      const init = fetcher.mock.calls[2]?.[1];
      expect(JSON.parse(init?.body as string).messages[2]).toMatchObject({
        role: "tool",
        tool_call_id: "call_1",
      });
    });
  });
  it("fails missing structured calls and does not manufacture calls from prose", async () => {
    const state = ownedFixture(vi.fn(async () => Response.json(completion())));
    await expect(state.lifecycle.probe()).rejects.toThrow("no prose repair");
  });
});
