import { describe, expect, inject, it } from "vitest";

import app from "./support/platform-request.js";

const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: "http://localhost:8788",
  AUTH_ISSUER_URL: "http://localhost:8788",
  MCP_RESOURCE_URL: "http://localhost:8787/mcp",
} as never;

describe("Platform HTTP and resource server boundary", () => {
  it("answers consecutive readiness requests through real PostgreSQL", async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await app.request("/ready", {}, env);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        status: "ready",
        service: "platform",
      });
    }
  });

  it("uses workspace routes and rejects unauthenticated requests", async () => {
    const workspace = await app.request(
      "/v1/projects/prj_invalid/workspace",
      {},
      env,
    );
    expect(workspace.status).toBe(401);
    const ensure = await app.request(
      "/v1/projects/prj_invalid/workspace/ensure",
      { method: "POST", headers: { "Idempotency-Key": "test" } },
      env,
    );
    expect(ensure.status).toBe(401);
    const stale = await app.request(
      "/v1/projects/prj_invalid/sandbox",
      {},
      env,
    );
    expect(stale.status).toBe(404);
  });

  it("challenges an unauthenticated MCP request with resource metadata", async () => {
    const response = await app.request(
      "http://localhost:8787/mcp",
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
    expect(response.headers.get("WWW-Authenticate")).toContain(
      "http://localhost:8787/.well-known/oauth-protected-resource/mcp",
    );
  });

  it("serves MCP protected resource metadata and does not serve auth endpoints", async () => {
    const response = await app.request(
      "http://localhost:8787/.well-known/oauth-protected-resource/mcp",
      { method: "GET" },
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      resource: "http://localhost:8787/mcp",
      authorization_servers: ["http://localhost:8788"],
    });

    const discovery = await app.request(
      "/.well-known/oauth-authorization-server/api/auth",
      { method: "GET" },
      env,
    );
    expect(discovery.status).toBe(404);

    const authEndpoint = await app.request(
      "/api/auth/sign-in/email",
      { method: "POST" },
      env,
    );
    expect(authEndpoint.status).toBe(404);

    const signInPage = await app.request("/sign-in", { method: "GET" }, env);
    expect(signInPage.status).toBe(404);

    const destroy = await app.request(
      "/test/workspace/destroy",
      { method: "POST" },
      env,
    );
    expect(destroy.status).toBe(404);
  });
});
