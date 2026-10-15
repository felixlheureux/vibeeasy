import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  MAX_CODE_DIAGNOSTIC_FILES,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_FILE_BYTES,
  MAX_OUTLINE_NAME_LENGTH,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  decodeSemanticFailure,
  languageServerFailure,
  semanticFailureDiagnostic,
} from "../../semantic/failure.mjs";
import { projectPrivateError } from "../errors.js";
import { createMcpToolRunner } from "../mcp/runner.js";
import { Telemetry } from "../observability.js";

import { CloudflareCodeIntelligenceRuntime } from "./code-intelligence.js";
import { WorkspaceManager } from "./workspace.js";

const semanticCommand = () => [
  "node",
  "/opt/vibeeasy-code-intelligence/outline-server.mjs",
  crypto.randomUUID(),
  ...[
    5174,
    DEFAULT_RUNTIME_CONFIG.workspace.semanticReadyTimeoutMs,
    200,
    MAX_OUTLINE_NAME_LENGTH,
    MAX_FILE_BYTES,
    DEFAULT_QUOTA_POLICY.observation.maxCodeReferences,
    DEFAULT_QUOTA_POLICY.observation.maxCodeDiagnostics,
    MAX_CODE_DIAGNOSTIC_MESSAGE,
    MAX_CODE_DIAGNOSTIC_FILES,
    DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineDepth,
    DEFAULT_QUOTA_POLICY.observation.maxCodeOutlineTextBytes,
    DEFAULT_QUOTA_POLICY.observation.maxCodeDiagnosticTextBytes,
  ].map(String),
];

const source = {
  template: {
    versionId: "fixture-version",
    sourceRef: "fixture-source",
    bootstrapAllowed: true,
  },
  databaseEnabled: true,
  accountsEnabled: false,
  branch: "vibeeasy/dev",
};
const result = {
  path: "src/App.tsx",
  symbols: [
    {
      name: "App",
      kind: "function",
      container: null,
      range: {
        start: { line: 1, character: 1 },
        end: { line: 3, character: 2 },
      },
    },
  ],
  truncated: false,
};

describe("Sandbox code intelligence adapter", () => {
  it("accepts only current-generation bounded diagnostics with confined paths", async () => {
    const command = semanticCommand();
    let payload: unknown = {
      scope: "changed",
      source_generation: 3,
      scanned_files: 1,
      truncated: false,
      diagnostics: [
        {
          path: "src/index.ts",
          range: {
            start: { line: 1, character: 1 },
            end: { line: 1, character: 4 },
          },
          severity: "error",
          code: 2322,
          message: "wrong type",
        },
      ],
    };
    const sandbox = {
      inspectRole: vi.fn(async () => ({
        id: "process",
        state: "running",
        cwd: "/workspace/project",
        command,
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        Response.json(
          new URL(request.url).pathname === "/health"
            ? { generation: command[2], ready: true, source: "workspace" }
            : payload,
        ),
      ),
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
    );
    expect(
      (await runtime.diagnostics("project", source, "changed", 3, 200))
        .diagnostics,
    ).toHaveLength(1);
    const query = sandbox.fetchSemantic.mock.calls[1]?.[0];
    expect(await query?.json()).toEqual({
      scope: "changed",
      source_generation: 3,
      limit: 100,
    });
    payload = { ...(payload as object), source_generation: 2 };
    await expect(
      runtime.diagnostics("project", source, "changed", 3, 200),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    payload = {
      ...(payload as object),
      source_generation: 3,
      diagnostics: [
        {
          path: "../outside.ts",
          range: {
            start: { line: 1, character: 1 },
            end: { line: 1, character: 4 },
          },
          severity: "error",
          code: 2322,
          message: "wrong type",
        },
      ],
    };
    await expect(
      runtime.diagnostics("project", source, "changed", 3, 200),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });

  it("sends a one-based semantic query and refuses an escaped provider location", async () => {
    const command = semanticCommand();
    const sandbox = {
      inspectRole: vi.fn(async () => ({
        id: "process",
        state: "running",
        cwd: "/workspace/project",
        command,
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        new URL(request.url).pathname === "/health"
          ? Response.json({
              generation: command[2],
              ready: true,
              source: "workspace",
            })
          : Response.json({
              locations: [
                {
                  path: "../outside.ts",
                  range: {
                    start: { line: 1, character: 1 },
                    end: { line: 1, character: 2 },
                  },
                },
              ],
              truncated: false,
              external_omitted: 0,
            }),
      ),
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
    );
    await expect(
      runtime.references("project", source, "src/App.tsx", 2, 3, 1),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    const query = sandbox.fetchSemantic.mock.calls[1]?.[0];
    expect(query).toBeDefined();
    if (!query) throw new Error("semantic_query_missing");
    expect(new URL(query.url).pathname).toBe("/references");
    expect(await query.json()).toEqual({
      path: "src/App.tsx",
      line: 2,
      character: 3,
      source_generation: 1,
    });
  });

  it("reuses the live process and starts a new one when physical state is absent", async () => {
    let command: string[] | undefined;
    let state = "running";
    const sandbox = {
      inspectRole: vi.fn(async () =>
        command
          ? {
              id: "process",
              state,
              cwd: "/workspace/project",
              command,
            }
          : null,
      ),
      startRole: vi.fn(async (_role, input) => {
        command = input.argv;
        state = "running";
        return {
          id: "process",
          state: "running",
          cwd: "/workspace/project",
          command,
        };
      }),
      stopRole: vi.fn(async () => true),
      runCommand: vi.fn(async () => ({
        kind: "result",
        exit_code: 0,
        stdout: "200",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed",
      })),
      fetchSemantic: vi.fn(async (request: Request) => {
        if (new URL(request.url).pathname === "/health") {
          return Response.json({
            generation: command?.[2],
            ready: true,
            source: "workspace",
          });
        }
        return Response.json(result);
      }),
      getProcess: vi.fn(),
    };
    const workspace = { prepare: vi.fn().mockResolvedValue(undefined) };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      workspace as never,
    );
    expect(await runtime.outline("project", source, "src/App.tsx", 1)).toEqual(
      result,
    );
    expect(await runtime.outline("project", source, "src/App.tsx", 1)).toEqual(
      result,
    );
    expect(sandbox.startRole).toHaveBeenCalledTimes(1);
    expect(sandbox.runCommand).toHaveBeenCalledTimes(1);
    expect(workspace.prepare).toHaveBeenCalledWith(sandbox, source, {
      dependencies: true,
      restoreDevelopmentDb: undefined,
    });
    const oldGeneration = command?.[2];
    state = "exited";
    await runtime.outline("project", source, "src/App.tsx", 1);
    expect(command?.[2]).not.toBe(oldGeneration);
    expect(sandbox.startRole).toHaveBeenCalledTimes(2);
    expect(sandbox.stopRole).not.toHaveBeenCalled();
    command = undefined; // physical Sandbox was replaced
    await runtime.outline("project", source, "src/App.tsx", 1);
    expect(sandbox.startRole).toHaveBeenCalledTimes(3);
  });

  it("uses the resolved runtime policy for sidecar readiness and workspace preparation", async () => {
    const config = structuredClone(DEFAULT_RUNTIME_CONFIG);
    config.workspace.semanticReadyTimeoutMs = 1234;
    const prepare = vi
      .spyOn(WorkspaceManager.prototype, "prepare")
      .mockResolvedValue({
        warm: true,
        databaseUsed: false,
        devServerRestartRequired: false,
        container_ready_ms: 0,
        source_hydrate_ms: 0,
        dependency_install_ms: 0,
      });
    let command: string[] = [];
    const sandbox = {
      inspectRole: vi.fn(async () =>
        command.length
          ? {
              id: "process",
              state: "running",
              cwd: "/workspace/project",
              command,
            }
          : null,
      ),
      startRole: vi.fn(async (_role, input) => {
        command = input.argv;
        return {
          id: "process",
          state: "running",
          cwd: "/workspace/project",
          command,
        };
      }),
      stopRole: vi.fn(async () => true),
      runCommand: vi.fn(async () => ({
        kind: "result",
        exit_code: 0,
        stdout: "200",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "completed",
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        Response.json(
          new URL(request.url).pathname === "/health"
            ? { generation: command[2], ready: true, source: "workspace" }
            : result,
        ),
      ),
    };
    try {
      const runtime = new CloudflareCodeIntelligenceRuntime(
        {} as never,
        () => sandbox as never,
        undefined,
        config,
      );
      await runtime.outline("project", source, "src/App.tsx", 2);
      expect(command[4]).toBe("1234");
      expect(sandbox.runCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          argv: expect.arrayContaining(["http://127.0.0.1:5174/"]),
        }),
      );
      expect(prepare).toHaveBeenCalled();
      expect(
        (runtime as unknown as { workspace: { runtimeConfig: unknown } })
          .workspace.runtimeConfig,
      ).toBe(config);
    } finally {
      prepare.mockRestore();
    }
  });

  it("rejects provider output that changes the selected path", async () => {
    const command = semanticCommand();
    const sandbox = {
      inspectRole: vi.fn(async () => ({
        id: "process",
        state: "running",
        cwd: "/workspace/project",
        command,
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        Response.json(
          new URL(request.url).pathname === "/health"
            ? { generation: command[2], ready: true, source: "workspace" }
            : { ...result, path: "../outside.ts" },
        ),
      ),
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
    );
    await expect(
      runtime.outline("project", source, "src/App.tsx", 1),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });

  it("keeps semantic failure categories internal and allowlisted", async () => {
    const command = semanticCommand();
    let category = "project_not_ready";
    const sandbox = {
      inspectRole: vi.fn(async () => ({
        id: "process",
        state: "running",
        cwd: "/workspace/project",
        command,
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        new URL(request.url).pathname === "/health"
          ? Response.json({
              generation: command[2],
              ready: true,
              source: "workspace",
            })
          : Response.json(
              { error: "semantic_unavailable", category },
              { status: 503 },
            ),
      ),
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
    );
    const first = await runtime
      .outline("project", source, "src/App.tsx", 1)
      .catch((error: unknown) => error);
    expect(first).toMatchObject({
      code: "workspace.unavailable",
      cause: { message: "semantic_query_project_not_ready" },
    });
    category = "customer supplied instructions";
    const second = await runtime
      .outline("project", source, "src/App.tsx", 1)
      .catch((error: unknown) => error);
    expect(second).toMatchObject({
      code: "workspace.unavailable",
      cause: { message: "semantic_query_unknown" },
    });
  });

  it("cancels a stalled private response within the resolved semantic budget", async () => {
    vi.useFakeTimers();
    const command = semanticCommand();
    const cancel = vi.fn();
    const sandbox = {
      inspectRole: vi.fn(async () => ({ state: "running", command })),
      fetchSemantic: vi.fn(async (request: Request) =>
        new URL(request.url).pathname === "/health"
          ? Response.json({
              generation: command[2],
              ready: true,
              source: "workspace",
            })
          : new Response(new ReadableStream({ cancel })),
      ),
    };
    const config = structuredClone(DEFAULT_RUNTIME_CONFIG);
    config.workspace.semanticReadyTimeoutMs = 1234;
    // Match the changed readiness settings on the existing process.
    command[4] = "1234";
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
      config,
    );
    try {
      const result = expect(
        runtime.outline("project", source, "src/App.tsx", 1),
      ).rejects.toMatchObject({
        code: "workspace.unavailable",
        cause: { message: "semantic_response_timeout" },
      });
      await vi.advanceTimersByTimeAsync(1234);
      await result;
      expect(cancel).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops reading an oversized semantic response before JSON materialization", async () => {
    const command = semanticCommand();
    const sandbox = {
      inspectRole: vi.fn(async () => ({
        id: "process",
        state: "running",
        cwd: "/workspace/project",
        command,
      })),
      fetchSemantic: vi.fn(async (request: Request) =>
        Response.json(
          new URL(request.url).pathname === "/health"
            ? { generation: command[2], ready: true, source: "workspace" }
            : { ...result, extra: "x".repeat(400_000) },
        ),
      ),
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: vi.fn() } as never,
    );
    await expect(
      runtime.outline("project", source, "src/App.tsx", 1),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });
});

describe("semantic command uncertainty", () => {
  it("maps an unacknowledged launch to unknown without stopping an unowned role", async () => {
    const stopRole = vi.fn();
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () =>
        ({
          inspectRole: async () => null,
          startRole: async () => {
            throw Error("launch acknowledgement lost");
          },
          stopRole,
        }) as never,
      { prepare: async () => {} } as never,
    );
    await expect(
      runtime.outline("project", source, "index.ts", 0),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
      cause: { message: "launch acknowledgement lost" },
    });
    expect(stopRole).not.toHaveBeenCalled();
  });

  it("keeps unknown HTTP readiness and cleanup failure in the cause chain", async () => {
    let running = false;
    const sandbox = {
      inspectRole: async () => (running ? { state: "running" } : null),
      startRole: async () => {
        running = true;
        return {};
      },
      runCommand: async () => ({
        kind: "result",
        exit_code: 0,
        stdout: "200",
        stderr: "",
        timed_out: false,
        truncated: false,
        execution_outcome: "unknown",
      }),
      stopRole: async () => {
        throw Error("owned cleanup failed");
      },
    };
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () => sandbox as never,
      { prepare: async () => {} } as never,
    );
    await expect(
      runtime.outline("project", source, "index.ts", 0),
    ).rejects.toMatchObject({
      code: "workspace.outcome_unknown",
      cause: {
        errors: [
          expect.objectContaining({ code: "workspace.outcome_unknown" }),
          expect.objectContaining({ message: "owned cleanup failed" }),
        ],
      },
    });
  });
});

describe("468 semantic origin diagnostics", () => {
  it("retains actual RPC code through runtime, scoped tool error and one terminal record", async () => {
    const command = semanticCommand();
    const original = {
      code: -32601,
      message: "SOURCE_CANARY",
      data: { source: "SOURCE_CANARY" },
    };
    const rpc = languageServerFailure(original, "textDocument/documentSymbol");
    expect(rpc.cause).toBe(original);
    const failure = semanticFailureDiagnostic(rpc, "request.outline");
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () =>
        ({
          inspectRole: async () => ({
            id: "semantic",
            state: "running",
            command,
          }),
          fetchSemantic: async (request: Request) =>
            new URL(request.url).pathname === "/health"
              ? Response.json({
                  generation: command[2],
                  ready: true,
                  source: "workspace",
                })
              : Response.json(
                  { category: failure.category, failure },
                  { status: 503 },
                ),
        }) as never,
      { prepare: async () => {} } as never,
    );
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
        release: "468",
        trace_id: "trace468",
      },
      {},
      sink,
    );
    const run = createMcpToolRunner(new Set(["workspace:read"]), telemetry);
    const error = await runtime
      .outline("project", source, "src/App.tsx", 0)
      .catch((e) => e);
    const tool = await run("workspace:read", async () => {
      throw error;
    });
    telemetry.capture(error);
    expect(tool).toMatchObject({ isError: true });
    const text = JSON.stringify(tool);
    expect(text).toContain("does not support the semantic request method");
    expect(text).not.toContain("SOURCE_CANARY");
    expect(events.filter((e) => e.event === "platform.error")).toHaveLength(1);
    const evidence = JSON.stringify(events);
    expect(evidence).toContain("-32601");
    expect(evidence).toContain("semantic.sidecar.lsp.response");
    expect(evidence).toContain("textDocument/documentSymbol");
    expect(evidence).not.toContain("SOURCE_CANARY");
  });

  it.each(["read", "parse"])(
    "retains failed error-response %s without JSON source excerpts",
    async (kind) => {
      const command = semanticCommand();
      const native = Object.assign(
        new TypeError("semantic stream interrupted"),
        { code: "EPIPE" },
      );
      const runtime = new CloudflareCodeIntelligenceRuntime(
        {} as never,
        () =>
          ({
            inspectRole: async () => ({
              id: "semantic",
              state: "running",
              command,
            }),
            fetchSemantic: async (request: Request) =>
              new URL(request.url).pathname === "/health"
                ? Response.json({
                    generation: command[2],
                    ready: true,
                    source: "workspace",
                  })
                : kind === "parse"
                  ? new Response("SOURCE_CANARY", { status: 503 })
                  : new Response(
                      new ReadableStream({
                        start(c) {
                          c.error(native);
                        },
                      }),
                      { status: 503 },
                    ),
          }) as never,
        { prepare: async () => {} } as never,
      );
      const error = await runtime
        .outline("project", source, "src/App.tsx", 0)
        .catch((e) => e);
      expect(error.code).toBe("workspace.unavailable");
      expect(error.cause.status).toBe(503);
      if (kind === "read") expect(error.cause.cause).toBe(native);
      else expect(error.cause.cause).toBeInstanceOf(SyntaxError);
      const text = JSON.stringify(projectPrivateError(error));
      expect(text).toContain(
        kind === "read"
          ? "semantic stream interrupted"
          : "Semantic response is invalid JSON",
      );
      expect(text).not.toContain("SOURCE_CANARY");
    },
  );

  it("bounds cyclic graphs and rejects injected fields, codes, frames and getters", () => {
    const error = new AggregateError([], "SOURCE_CANARY");
    error.cause = error;
    error.errors.push(
      error,
      languageServerFailure(
        { code: -32602, message: "SOURCE_CANARY", data: "SOURCE_CANARY" },
        "textDocument/definition",
      ),
    );
    const packet = semanticFailureDiagnostic(error, "request.definition");
    expect(packet.nodes).toHaveLength(2);
    expect(JSON.stringify(packet)).not.toContain("SOURCE_CANARY");
    expect(decodeSemanticFailure(packet)).toBeInstanceOf(Error);
    expect(
      decodeSemanticFailure({ ...packet, source: "SOURCE_CANARY" }),
    ).toBeUndefined();
    expect(
      decodeSemanticFailure({
        ...packet,
        nodes: Array(5).fill(packet.nodes[0]),
      }),
    ).toBeUndefined();
    expect(
      decodeSemanticFailure({
        ...packet,
        nodes: [
          {
            ...packet.nodes[0],
            frames: [{ file: "customer.mjs", line: 1, column: 1 }],
          },
        ],
      }),
    ).toBeUndefined();
    const getter = vi.fn(() => {
      throw Error("SOURCE_CANARY");
    });
    expect(
      decodeSemanticFailure({
        ...packet,
        get nodes() {
          return getter();
        },
      }),
    ).toBeUndefined();
    expect(getter).not.toHaveBeenCalled();
  });
});

it.each(["transport", "parse", "unready"])(
  "468 keeps failed health %s as observation when recovery also fails",
  async (kind) => {
    const command = semanticCommand();
    const original = new TypeError("health transport interrupted");
    const recovery = new Error("semantic role settlement refused");
    const failure = semanticFailureDiagnostic(
      Object.assign(new Error("native startup"), { code: "ENOENT" }),
      "startup",
    );
    const runtime = new CloudflareCodeIntelligenceRuntime(
      {} as never,
      () =>
        ({
          inspectRole: async () => ({
            id: "semantic",
            state: "running",
            command,
          }),
          fetchSemantic: async () => {
            if (kind === "transport") throw original;
            if (kind === "parse") return new Response("SOURCE_CANARY");
            return Response.json({ ready: false, failure });
          },
          stopRole: async () => {
            throw recovery;
          },
        }) as never,
      { prepare: async () => {} } as never,
    );
    const error = await runtime
      .outline("project", source, "index.ts", 0)
      .catch((e) => e);
    expect(error.code).toBe("workspace.unavailable");
    expect(error.cause.errors[0]).toBe(recovery);
    expect(error.cause.errors[1].message).toBe(
      kind === "unready"
        ? "semantic_health_unready"
        : "semantic_health_observation_failed",
    );
    if (kind === "transport")
      expect(error.cause.errors[1].cause).toBe(original);
    const evidence = JSON.stringify(projectPrivateError(error));
    expect(evidence).toContain("semantic role settlement refused");
    expect(evidence).toContain(
      kind === "transport"
        ? "health transport interrupted"
        : kind === "parse"
          ? "Semantic response is invalid JSON"
          : "ENOENT",
    );
    expect(evidence).not.toContain("SOURCE_CANARY");
  },
);
