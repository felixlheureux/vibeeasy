import { DEFAULT_QUOTA_POLICY, DEFAULT_RUNTIME_CONFIG } from "@vibeeasy/config";
import {
  MAX_CODE_DIAGNOSTIC_FILES,
  MAX_CODE_DIAGNOSTIC_MESSAGE,
  MAX_FILE_BYTES,
  MAX_OUTLINE_NAME_LENGTH,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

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
  repository_full_name: "owner/project",
  branch: "vibeeasy/dev",
  repository_id: 1,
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
      listProcesses: vi.fn(async () => [
        { id: "process", state: "running", cwd: "/workspace/project", command },
      ]),
      fetch: vi.fn(async (request: Request) =>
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
    const query = sandbox.fetch.mock.calls[1]?.[0];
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
      listProcesses: vi.fn(async () => [
        { id: "process", state: "running", cwd: "/workspace/project", command },
      ]),
      fetch: vi.fn(async (request: Request) =>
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
    const query = sandbox.fetch.mock.calls[1]?.[0];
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
    const handle = {
      waitForPort: vi.fn().mockResolvedValue(undefined),
      kill: vi.fn(),
    };
    const sandbox = {
      listProcesses: vi.fn(async () =>
        command
          ? [
              {
                id: "process",
                state: "running",
                cwd: "/workspace/project",
                command,
              },
            ]
          : [],
      ),
      exec: vi.fn(async (argv: string[]) => {
        command = argv;
        return handle;
      }),
      fetch: vi.fn(async (request: Request) => {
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
    expect(sandbox.exec).toHaveBeenCalledTimes(1);
    expect(handle.waitForPort).toHaveBeenCalledTimes(1);
    expect(workspace.prepare).toHaveBeenCalledWith(sandbox, source, {
      dependencies: true,
    });
    command = undefined; // physical Sandbox was replaced
    await runtime.outline("project", source, "src/App.tsx", 1);
    expect(sandbox.exec).toHaveBeenCalledTimes(2);
  });

  it("uses the resolved runtime policy for sidecar readiness and workspace preparation", async () => {
    const config = structuredClone(DEFAULT_RUNTIME_CONFIG);
    config.workspace.semanticReadyTimeoutMs = 1234;
    const prepare = vi
      .spyOn(WorkspaceManager.prototype, "prepare")
      .mockResolvedValue({
        warm: true,
        devServerRestartRequired: false,
        container_ready_ms: 0,
        git_policy_ms: 0,
        git_hydrate_ms: 0,
        dependency_install_ms: 0,
      });
    let command: string[] = [];
    const waitForPort = vi.fn().mockResolvedValue(undefined);
    const sandbox = {
      listProcesses: vi.fn(async () => []),
      exec: vi.fn(async (argv: string[]) => {
        command = argv;
        return { waitForPort, kill: vi.fn() };
      }),
      fetch: vi.fn(async (request: Request) =>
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
      expect(waitForPort).toHaveBeenCalledWith(
        5174,
        expect.objectContaining({ timeout: 1234 }),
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
      listProcesses: vi.fn(async () => [
        { id: "process", state: "running", cwd: "/workspace/project", command },
      ]),
      fetch: vi.fn(async (request: Request) =>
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
      listProcesses: vi.fn(async () => [
        { id: "process", state: "running", cwd: "/workspace/project", command },
      ]),
      fetch: vi.fn(async (request: Request) =>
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

  it("stops reading an oversized semantic response before JSON materialization", async () => {
    const command = semanticCommand();
    const sandbox = {
      listProcesses: vi.fn(async () => [
        { id: "process", state: "running", cwd: "/workspace/project", command },
      ]),
      fetch: vi.fn(async (request: Request) =>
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
