import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  mcpFetch: vi.fn(async () => new Response("ok")),
  callTool: undefined as undefined | (() => Promise<unknown>),
  makeClient: vi.fn<() => object>(),
}));

// Inject only the pg client factory; retain the real connected scope and Drizzle.
vi.mock("@vibeeasy/db", async (importOriginal) => {
  const original = await importOriginal<typeof import("@vibeeasy/db")>();
  return {
    ...original,
    withConnectedDatabase: (
      input: Parameters<typeof original.withConnectedDatabase>[0],
      action: Parameters<typeof original.withConnectedDatabase>[1],
      report: Parameters<typeof original.withConnectedDatabase>[2],
    ) =>
      original.withConnectedDatabase(
        input,
        action,
        report,
        () => mocks.makeClient() as never,
      ),
  };
});
vi.mock("@modelcontextprotocol/server", () => ({
  McpServer: class {
    tool = vi.fn();
  },
  createMcpHandler: vi.fn((factory: () => unknown) => {
    factory();
    return { fetch: mocks.mcpFetch };
  }),
}));
vi.mock("../projects/mcp.js", () => ({
  registerProjectsMcpTools: (
    _server: unknown,
    projects: ProjectsService,
    actor: never,
    run: (scope: string, action: () => Promise<unknown>) => Promise<unknown>,
  ) => {
    mocks.callTool = () => run("projects:read", () => projects.list(actor));
  },
}));
vi.mock("../ide/mcp.js", () => ({ registerIdeMcpTools: () => {} }));
vi.mock("../deployments/mcp.js", () => ({
  registerDeploymentsMcpTools: () => {},
}));

import { restError, VibeEasyError } from "../errors.js";
import { handleMcp } from "../mcp/resource-server.js";
import { Telemetry } from "../observability.js";
import { ProjectsService } from "../projects/service.js";
import { createApiApp } from "./api.js";
import type { AppBindings } from "./context.js";
import { withActor } from "./context.js";

const dummyEnv = {
  HYPERDRIVE: { connectionString: "postgres://fake:fake@127.0.0.1:5432/fake" },
  AUTH_ISSUER_URL: "http://localhost:8788",
  AUTH: {
    validateToken: async (audience: string) => ({
      props: { userId: "agent-1" },
      audience,
      scope: ["projects:read"],
    }),
  },
  BETTER_AUTH_URL: "http://localhost:8788",
  BETTER_AUTH_SECRET: "test-secret-thirty-two-characters-long",
  MCP_RESOURCE_URL: "http://localhost:8787/mcp",
  VIBEEASY_ENVIRONMENT: "test",
  VIBEEASY_RELEASE: "test",
} as never;

function instrumentClient(
  options: { close?: () => Promise<void>; query?: () => Promise<unknown> } = {},
) {
  const connect = vi.fn(async () => {});
  const end = vi.fn(options.close ?? (async () => {}));
  const query = vi.fn(
    options.query ?? (async () => ({ rows: [{ val: 1 }], rowCount: 1 })),
  );
  mocks.makeClient.mockImplementation(() => ({ connect, end, query }));
  return { connect, end, query };
}

function telemetry(emit?: (record: Record<string, unknown>) => void) {
  return new Telemetry(
    {
      service: "platform",
      environment: "test",
      release: "test",
      trace_id: crypto.randomUUID(),
    },
    {},
    emit ? { log: emit, warn: emit, error: emit } : undefined,
  );
}

describe("Platform connected database lifetime", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.mcpFetch.mockReset().mockResolvedValue(new Response("ok"));
    mocks.makeClient.mockReset();
    mocks.callTool = undefined;
  });

  it.each(["success", "action", "cleanup", "both", "denied"] as const)(
    "withActor %s retains response and original causes with one connected close",
    async (mode) => {
      const { connect, end } = instrumentClient({
        close: async () => {
          if (mode === "cleanup" || mode === "both")
            throw new Error(
              "distinct principal connection close rejected password=private-db",
            );
        },
      });
      const records: Record<string, unknown>[] = [];
      const t = telemetry((record) => records.push(record));
      const app = new Hono<AppBindings>();
      app.use("*", async (c, next) => {
        c.set("actor", { userId: "owner" });
        c.set("telemetry", t);
        await next();
      });
      app.onError((error) => restError(error, t.capture(error)));
      app.get("/owned", (c) =>
        withActor(c, async () => {
          if (mode === "action" || mode === "both")
            throw new Error("distinct principal action failed");
          if (mode === "denied") throw new VibeEasyError("project.not_found");
          return new Response("completed", {
            status: 202,
            headers: {
              "Set-Cookie": "session=private-cookie; HttpOnly",
              Location: "/next",
            },
          });
        }),
      );
      const response = await app.request("/owned", {}, dummyEnv);
      expect(response.status).toBe(
        mode === "action" || mode === "both"
          ? 500
          : mode === "denied"
            ? 404
            : 202,
      );
      expect(connect).toHaveBeenCalledOnce();
      expect(end).toHaveBeenCalledOnce();
      const failures = records.filter(
        (record) => record.event === "platform.error",
      );
      expect(failures).toHaveLength(
        mode === "success" || mode === "denied" ? 0 : 1,
      );
      const graph = JSON.stringify(failures[0]?.["exception.evidence"]);
      if (mode === "action" || mode === "both")
        expect(graph).toContain("distinct principal action failed");
      if (mode === "cleanup" || mode === "both") {
        expect(graph).toContain("distinct principal connection close rejected");
        expect(graph).not.toContain("private-db");
      }
      if (mode === "success" || mode === "cleanup") {
        expect(await response.text()).toBe("completed");
        expect(response.headers.get("Set-Cookie")).toBe(
          "session=private-cookie; HttpOnly",
        );
        expect(response.headers.get("Location")).toBe("/next");
      }
    },
  );

  it.each(["success", "action", "cleanup", "both"] as const)(
    "readiness %s retains the completed status and safe cleanup evidence",
    async (mode) => {
      const { connect, end } = instrumentClient({
        close: async () => {
          if (mode === "cleanup" || mode === "both")
            throw new Error("distinct readiness close failure");
        },
        query: async () => {
          if (mode === "action" || mode === "both")
            throw new Error(
              "DB fatal error postgres://user:db-password@localhost/main",
            );
          return { rows: [{ val: 1 }], rowCount: 1 };
        },
      });
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await createApiApp().request("/ready", {}, dummyEnv);
      expect(response.status).toBe(
        mode === "action" || mode === "both" ? 503 : 200,
      );
      expect(connect).toHaveBeenCalledOnce();
      expect(end).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalledTimes(mode === "success" ? 0 : 1);
      const graph = JSON.stringify(
        (log.mock.calls[0]?.[0] as Record<string, unknown> | undefined)?.[
          "exception.evidence"
        ],
      );
      if (mode === "cleanup" || mode === "both")
        expect(graph).toContain("distinct readiness close failure");
      if (mode === "action" || mode === "both")
        expect(graph).toContain("DB fatal error");
      expect(JSON.stringify(log.mock.calls)).not.toContain("db-password");
      expect(await response.text()).not.toContain("distinct");
    },
  );

  it("MCP authentication and discovery never acquire PostgreSQL", async () => {
    const { connect, end } = instrumentClient();
    const t = telemetry();
    const unauth = await handleMcp(
      new Request("http://localhost:8787/mcp", { method: "POST" }),
      dummyEnv,
      t,
      {} as never,
    );
    expect(unauth.status).toBe(401);
    await handleMcp(
      new Request("http://localhost:8787/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer test-token" },
      }),
      dummyEnv,
      t,
      {} as never,
    );
    expect(connect).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
  });

  it("opens a fresh connected scope for each tool call in one MCP request", async () => {
    const clients: {
      connect: ReturnType<typeof vi.fn>;
      end: ReturnType<typeof vi.fn>;
    }[] = [];
    mocks.makeClient.mockImplementation(() => {
      const client = {
        connect: vi.fn(async () => {}),
        end: vi.fn(async () => {}),
        query: vi.fn(async () => ({ rows: [], rowCount: 0 })),
      };
      clients.push(client);
      return client;
    });
    vi.spyOn(ProjectsService.prototype, "list").mockResolvedValue({
      projects: [],
      has_more: false,
      next_cursor: null,
    });
    mocks.mcpFetch.mockImplementationOnce(async () => {
      await mocks.callTool?.();
      await mocks.callTool?.();
      return new Response("ok");
    });
    const response = await handleMcp(
      new Request("http://localhost:8787/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer test-token" },
      }),
      dummyEnv,
      telemetry(),
      {} as never,
    );
    expect(response.status).toBe(200);
    expect(clients).toHaveLength(2);
    for (const client of clients) {
      expect(client.connect).toHaveBeenCalledOnce();
      expect(client.end).toHaveBeenCalledOnce();
    }
    expect(clients[0]).not.toBe(clients[1]);
  });

  it.each(["complete", "cancel", "failure"] as const)(
    "settles a started MCP tool scope after streamed response %s",
    async (outcome) => {
      const { connect, end } = instrumentClient();
      const toolStarted = Promise.withResolvers<void>();
      const finishTool = Promise.withResolvers<void>();
      vi.spyOn(ProjectsService.prototype, "list").mockImplementation(
        async () => {
          toolStarted.resolve();
          await finishTool.promise;
          return { projects: [], has_more: false, next_cursor: null };
        },
      );
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const stream = new ReadableStream<Uint8Array>({
        start(value) {
          controller = value;
        },
      });
      mocks.mcpFetch.mockImplementationOnce(async () => {
        void mocks.callTool?.();
        await toolStarted.promise;
        return new Response(stream, {
          headers: { "Content-Type": "text/event-stream" },
        });
      });
      const response = await handleMcp(
        new Request("http://localhost:8787/mcp", {
          method: "POST",
          headers: { Authorization: "Bearer test-token" },
        }),
        dummyEnv,
        telemetry(),
        {} as never,
      );
      expect(connect).toHaveBeenCalledOnce();
      expect(end).not.toHaveBeenCalled();
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Expected streamed response");
      if (outcome === "cancel") {
        const cancelled = reader.cancel();
        finishTool.resolve();
        await cancelled;
      } else if (outcome === "failure") {
        controller.error(new Error("Stream interrupted"));
        const reading = reader.read();
        finishTool.resolve();
        await expect(reading).rejects.toThrow("Stream interrupted");
      } else {
        controller.enqueue(new TextEncoder().encode("data: result\n\n"));
        expect((await reader.read()).done).toBe(false);
        controller.close();
        const reading = reader.read();
        finishTool.resolve();
        expect((await reading).done).toBe(true);
      }
      expect(end).toHaveBeenCalledOnce();
    },
  );

  it("keeps stream failure primary when a started tool also fails to close", async () => {
    const { end } = instrumentClient({
      close: async () => {
        throw new Error("distinct MCP close failure");
      },
    });
    const records: Record<string, unknown>[] = [];
    const toolStarted = Promise.withResolvers<void>();
    const finishTool = Promise.withResolvers<void>();
    vi.spyOn(ProjectsService.prototype, "list").mockImplementation(async () => {
      toolStarted.resolve();
      await finishTool.promise;
      return { projects: [], has_more: false, next_cursor: null };
    });
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(value) {
        controller = value;
      },
    });
    mocks.mcpFetch.mockImplementationOnce(async () => {
      void mocks.callTool?.();
      await toolStarted.promise;
      return new Response(stream, {
        headers: { "Content-Type": "text/event-stream" },
      });
    });
    const response = await handleMcp(
      new Request("http://localhost:8787/mcp", {
        method: "POST",
        headers: { Authorization: "Bearer test-token" },
      }),
      dummyEnv,
      telemetry((record) => records.push(record)),
      {} as never,
    );
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Expected streamed response");
    controller.error(new Error("distinct stream failure"));
    const reading = reader.read();
    finishTool.resolve();
    await expect(reading).rejects.toThrow("distinct stream failure");
    expect(end).toHaveBeenCalledOnce();
    const failures = records.filter(
      (record) => record.event === "platform.error",
    );
    expect(failures).toHaveLength(1);
    expect(JSON.stringify(failures[0]?.["exception.evidence"])).toContain(
      "distinct MCP close failure",
    );
  });
});
