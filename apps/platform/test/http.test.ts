import { describe, expect, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../src/index.js";

describe("control-plane HTTP boundary", () => {
  it("returns a matching request ID with a safe validation error", async () => {
    const response = await app.request("/v1/apps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const requestId = response.headers.get("Request-Id");
    expect(requestId).toMatch(/^req_[0-9a-z]{26}$/);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED", request_id: requestId },
    });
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
