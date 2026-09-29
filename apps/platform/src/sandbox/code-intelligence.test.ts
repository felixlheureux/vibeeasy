import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

import { CloudflareCodeIntelligenceRuntime } from "./code-intelligence.js";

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
  it("sends a one-based semantic query and refuses an escaped provider location", async () => {
    const command = [
      "node",
      "/opt/vibeeasy-code-intelligence/outline-server.mjs",
      crypto.randomUUID(),
    ];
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
      runtime.references("project", source, "src/App.tsx", 2, 3),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
    const query = sandbox.fetch.mock.calls[1]?.[0];
    expect(query).toBeDefined();
    if (!query) throw new Error("semantic_query_missing");
    expect(new URL(query.url).pathname).toBe("/references");
    expect(await query.json()).toEqual({
      path: "src/App.tsx",
      line: 2,
      character: 3,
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
    expect(await runtime.outline("project", source, "src/App.tsx")).toEqual(
      result,
    );
    expect(await runtime.outline("project", source, "src/App.tsx")).toEqual(
      result,
    );
    expect(sandbox.exec).toHaveBeenCalledTimes(1);
    expect(handle.waitForPort).toHaveBeenCalledTimes(1);
    expect(workspace.prepare).toHaveBeenCalledWith(sandbox, source, {
      dependencies: true,
    });
    command = undefined; // physical Sandbox was replaced
    await runtime.outline("project", source, "src/App.tsx");
    expect(sandbox.exec).toHaveBeenCalledTimes(2);
  });

  it("rejects provider output that changes the selected path", async () => {
    const command = [
      "node",
      "/opt/vibeeasy-code-intelligence/outline-server.mjs",
      crypto.randomUUID(),
    ];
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
      runtime.outline("project", source, "src/App.tsx"),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });

  it("stops reading an oversized semantic response before JSON materialization", async () => {
    const command = [
      "node",
      "/opt/vibeeasy-code-intelligence/outline-server.mjs",
      crypto.randomUUID(),
    ];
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
      runtime.outline("project", source, "src/App.tsx"),
    ).rejects.toMatchObject({ code: "workspace.unavailable" });
  });
});
