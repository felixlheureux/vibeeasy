import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  mcpFetch: vi.fn(async () => new Response("ok")),
}));

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

vi.mock("@better-auth/mcp", () => ({
  createMcpProtectedRequestHandler: vi.fn(
    (
      _config: unknown,
      callback: (
        req: Request,
        claims: { sub: string; scope: string },
      ) => Promise<Response>,
    ) => {
      return async (req: Request) => {
        if (!req.headers.has("Authorization")) {
          return new Response("Unauthorized", { status: 401 });
        }
        return callback(req, { sub: "agent-1", scope: "vibeeasy:read" });
      };
    },
  ),
}));

vi.mock("@modelcontextprotocol/server", () => ({
  McpServer: class {
    tool = vi.fn();
  },
  createMcpHandler: vi.fn(() => ({
    fetch: mocks.mcpFetch,
  })),
}));

import * as dbModule from "@vibeeasy/db";
import { handleMcp } from "../mcp/server.js";
import { Telemetry } from "../observability.js";
import { ProjectsService } from "../projects/service.js";
import { createApiApp } from "./api.js";
import { withActor } from "./context.js";
import * as sessionVerifierModule from "./session-verifier.js";

describe("Database client request lifecycle and ownership invariants (platform)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const dummyEnv = {
    HYPERDRIVE: {
      connectionString: "postgres://fake:fake@127.0.0.1:5432/fake",
    },
    BETTER_AUTH_URL: "http://localhost:8788",
    BETTER_AUTH_SECRET: "test-secret-thirty-two-characters-long",
    MCP_RESOURCE_URL: "http://localhost:8787/mcp",
    VIBEEASY_ENVIRONMENT: "test",
    VIBEEASY_RELEASE: "test",
  } as never;

  it("1. successful request closes/releases handle", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
        execute: vi.fn(async () => ({ rows: [{ val: 1 }] })),
      } as never;
    });

    const app = createApiApp();
    const response = await app.request("/ready", {}, dummyEnv);

    expect(response.status).toBe(200);
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);

    // Also verify withActor request boundary on success
    let withActorClosed = false;
    const telemetry = new Telemetry({
      service: "platform",
      environment: "test",
      release: "test",
      trace_id: "test",
    });
    const mockContext = {
      env: dummyEnv,
      req: { raw: new Request("http://localhost:8787") },
      get: vi.fn(() => telemetry),
      set: vi.fn(),
    };

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: {
          end: vi.fn(async () => {
            withActorClosed = true;
          }),
        },
      } as never;
    });

    vi.spyOn(sessionVerifierModule, "createSessionVerifier").mockReturnValue({
      verify: async () => ({
        kind: "authenticated",
        principal: { userId: "user-123" },
      }),
    } as never);

    const result = await withActor(
      mockContext as never,
      async () => "success-result",
    );

    expect(result).toBe("success-result");
    expect(withActorClosed).toBe(true);
  });

  it("2. thrown service error closes/releases handle", async () => {
    let closed = false;
    const endSpy = vi.fn(async () => {
      closed = true;
    });

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
        execute: vi.fn(async () => {
          throw new Error(
            "DB fatal error postgres://user:db-password@localhost/main",
          );
        }),
      } as never;
    });

    const app = createApiApp();
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await app.request("/ready", {}, dummyEnv);

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: "database unavailable",
    });
    expect(logged).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "postgresql",
        phase: "readiness",
        "exception.message": expect.stringContaining("DB fatal error"),
      }),
      expect.any(Error),
    );
    expect(JSON.stringify(logged.mock.calls)).not.toContain("db-password");
    logged.mockRestore();
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(closed).toBe(true);

    // Also verify withActor closes handle when action throws
    let withActorClosed = false;
    const telemetry = new Telemetry({
      service: "platform",
      environment: "test",
      release: "test",
      trace_id: "test",
    });
    const mockContext = {
      env: dummyEnv,
      req: { raw: new Request("http://localhost:8787") },
      get: vi.fn(() => telemetry),
      set: vi.fn(),
    };

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: {
          end: vi.fn(async () => {
            withActorClosed = true;
          }),
        },
      } as never;
    });

    vi.spyOn(sessionVerifierModule, "createSessionVerifier").mockReturnValue({
      verify: async () => ({
        kind: "authenticated",
        principal: { userId: "user-123" },
      }),
    } as never);

    await expect(
      withActor(mockContext as never, async () => {
        throw new Error("Business logic failed");
      }),
    ).rejects.toThrow("Business logic failed");

    expect(withActorClosed).toBe(true);
  });

  it("4. MCP handler closes/releases handle", async () => {
    let mcpDbClosed = false;
    const endSpy = vi.fn(async () => {
      mcpDbClosed = true;
    });

    vi.spyOn(dbModule, "createDb").mockImplementation(() => {
      return {
        $client: { end: endSpy },
      } as never;
    });

    const telemetry = new Telemetry({
      service: "platform",
      environment: "test",
      release: "test",
      trace_id: "test",
    });

    // Unauthenticated MCP request rejects before db creation
    const unauthReq = new Request("http://localhost:8787/mcp", {
      method: "POST",
    });
    const res = await handleMcp(unauthReq, dummyEnv, telemetry);
    expect(res.status).toBe(401);
    expect(endSpy).not.toHaveBeenCalled();

    // Authenticated MCP request executes inside try/finally and releases db handle
    const authReq = new Request("http://localhost:8787/mcp", {
      method: "POST",
      headers: { Authorization: "Bearer test-token" },
    });

    await handleMcp(authReq, dummyEnv, telemetry);
    expect(endSpy).toHaveBeenCalledTimes(1);
    expect(mcpDbClosed).toBe(true);
  });

  it.each(["complete", "cancel", "failure"])(
    "keeps the MCP database alive until streamed response %s",
    async (outcome) => {
      const endSpy = vi.fn(async () => {});
      vi.spyOn(dbModule, "createDb").mockReturnValue({
        $client: { end: endSpy },
      } as never);
      let controller!: ReadableStreamDefaultController<Uint8Array>;
      const stream = new ReadableStream<Uint8Array>({
        start(value) {
          controller = value;
        },
      });
      mocks.mcpFetch.mockResolvedValueOnce(
        new Response(stream, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
      const telemetry = new Telemetry({
        service: "platform",
        environment: "test",
        release: "test",
        trace_id: "test",
      });
      const response = await handleMcp(
        new Request("http://localhost:8787/mcp", {
          method: "POST",
          headers: { Authorization: "Bearer test-token" },
        }),
        dummyEnv,
        telemetry,
      );
      expect(endSpy).not.toHaveBeenCalled();
      if (!response.body) throw new Error("Expected streamed response");
      const reader = response.body.getReader();
      if (outcome === "cancel") {
        await reader.cancel();
      } else if (outcome === "failure") {
        controller.error(new Error("Stream interrupted"));
        await expect(reader.read()).rejects.toThrow("Stream interrupted");
      } else {
        controller.enqueue(new TextEncoder().encode("data: result\n\n"));
        expect((await reader.read()).done).toBe(false);
        expect(endSpy).not.toHaveBeenCalled();
        controller.close();
        expect((await reader.read()).done).toBe(true);
      }
      expect(endSpy).toHaveBeenCalledTimes(1);
    },
  );

  it("5. no service closes a shared handle it does not own", async () => {
    const endSpy = vi.fn(async () => {});
    const mockDb = {
      $client: { end: endSpy },
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([
        {
          id: "0191eb5d-0000-7000-8000-000000000001",
          name: "Workspace",
          slug: "w",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]),
    };

    const mockGithub = {
      ensureRepository: vi.fn(async () => ({
        id: 1,
        fullName: "vibeeasy/app-test",
        mainSha: "sha-1",
        developmentSha: "sha-2",
      })),
    };

    const service = new ProjectsService(mockDb as never, mockGithub);

    (
      service as unknown as { requireMember: () => Promise<void> }
    ).requireMember = vi.fn(async () => {});

    // Call service methods with the shared db handle
    await service.list({ userId: "user-1" });

    // The service must NOT close the db handle
    expect(endSpy).not.toHaveBeenCalled();
  });
});
