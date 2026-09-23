import { describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../src/index.js";

const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: "http://localhost:8787",
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
} as never;

describe("MCP HTTP boundary with PostgreSQL", () => {
  it("uses workspace routes and rejects stale sandbox routes", async () => {
    const workspace = await app.request(
      "/v1/apps/app_invalid/workspace",
      {},
      env,
    );
    expect(workspace.status).toBe(401);
    const ensure = await app.request(
      "/v1/apps/app_invalid/workspace/ensure",
      { method: "POST", headers: { "Idempotency-Key": "test" } },
      env,
    );
    expect(ensure.status).toBe(401);
    const stale = await app.request("/v1/apps/app_invalid/sandbox", {}, env);
    expect(stale.status).toBe(404);
  });

  it("challenges an unauthenticated MCP request", async () => {
    const response = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      env,
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toContain(
      "resource_metadata",
    );
  });

  it("serves MCP protected resource metadata", async () => {
    const response = await app.request(
      "/.well-known/oauth-protected-resource",
      { method: "GET" },
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      resource: "http://localhost:8787/mcp",
    });

    const discovery = await app.request(
      "/.well-known/oauth-authorization-server/api/auth",
      { method: "GET" },
      env,
    );
    expect(discovery.status).toBe(200);
    expect(await discovery.json()).toMatchObject({
      issuer: "http://localhost:8787/api/auth",
    });
  });
});
