import { describe, expect, it } from "vitest";
import app from "../src/index.js";

const env = {
  HYPERDRIVE: { connectionString: "postgres://fake:fake@127.0.0.1:5432/fake" },
  BETTER_AUTH_URL: "http://localhost:8788",
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: "http://localhost:8787/mcp",
} as never;

describe("Auth Worker routing", () => {
  it("serves health check", async () => {
    const response = await app.request("/health", {}, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("serves sign-in page", async () => {
    const response = await app.request("/sign-in", {}, env);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Sign in to VibeEasy");
  });

  it("does not serve product or MCP routes", async () => {
    const mcp = await app.request("/mcp", { method: "POST" }, env);
    expect(mcp.status).toBe(404);

    const apps = await app.request("/v1/apps", {}, env);
    expect(apps.status).toBe(404);

    const protectedResource = await app.request(
      "/.well-known/oauth-protected-resource",
      {},
      env,
    );
    expect(protectedResource.status).toBe(404);
  });
});
