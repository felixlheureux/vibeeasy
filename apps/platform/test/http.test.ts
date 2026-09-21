import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../src/index.js";

describe("control-plane HTTP boundary", () => {
  it("uses the same problem adapter for an unknown API route", async () => {
    const response = await app.request("/v1/unknown");
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    expect(await response.json()).toMatchObject({
      code: "request.not_found",
      retry: "never",
    });
  });

  it("returns a matching request ID with a safe validation error", async () => {
    const response = await app.request("/v1/apps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const requestId = response.headers.get("Request-Id");
    expect(requestId).toMatch(/^req_[0-9a-z]{26}$/);
    expect(response.status).toBe(400);
    expect(response.headers.get("Content-Type")).toContain(
      "application/problem+json",
    );
    const problem = (await response.json()) as { error_id: string };
    expect(problem).toMatchObject({
      code: "request.validation_failed",
      error_id: expect.any(String),
      retry: "never",
      status: 400,
    });
    expect(problem.error_id).not.toBe(requestId);
    expect(response.headers.get("Operation-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("preserves a caller operation ID across separate requests", async () => {
    const operationId = crypto.randomUUID();
    const responses = await Promise.all([
      app.request("/v1/unknown", { headers: { "Operation-Id": operationId } }),
      app.request("/v1/unknown", { headers: { "Operation-Id": operationId } }),
    ]);
    expect(responses[0]?.headers.get("Operation-Id")).toBe(operationId);
    expect(responses[1]?.headers.get("Operation-Id")).toBe(operationId);
    expect(responses[0]?.headers.get("Request-Id")).not.toBe(
      responses[1]?.headers.get("Request-Id"),
    );
  });

  it.skipIf(!process.env.VIBEEASY_TEST_DATABASE_URL)(
    "challenges an unauthenticated MCP request",
    async () => {
      const response = await app.request(
        "/mcp",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        },
        {
          HYPERDRIVE: {
            connectionString: process.env.VIBEEASY_TEST_DATABASE_URL,
          },
          BETTER_AUTH_URL: "http://localhost:8787",
          BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
        } as never,
      );
      expect(response.status).toBe(401);
      expect(response.headers.get("WWW-Authenticate")).toContain(
        "resource_metadata",
      );
    },
  );

  it.skipIf(!process.env.VIBEEASY_TEST_DATABASE_URL)(
    "serves MCP protected resource metadata",
    async () => {
      const response = await app.request(
        "/.well-known/oauth-protected-resource",
        { method: "GET" },
        {
          HYPERDRIVE: {
            connectionString: process.env.VIBEEASY_TEST_DATABASE_URL,
          },
          BETTER_AUTH_URL: "http://localhost:8787",
          BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
        } as never,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        resource: "http://localhost:8787/mcp",
      });

      const discovery = await app.request(
        "/.well-known/oauth-authorization-server/api/auth",
        { method: "GET" },
        {
          HYPERDRIVE: {
            connectionString: process.env.VIBEEASY_TEST_DATABASE_URL,
          },
          BETTER_AUTH_URL: "http://localhost:8787",
          BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
        } as never,
      );
      expect(discovery.status).toBe(200);
      expect(await discovery.json()).toMatchObject({
        issuer: "http://localhost:8787/api/auth",
      });
    },
  );
});
