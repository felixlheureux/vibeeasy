import { readFile } from "node:fs/promises";
import { MAX_DASHBOARD_HANDOFF_BYTES } from "@vibeeasy/contracts";
import { describe, expect, it } from "vitest";
import app from "../src/index.js";
import { MAX_OAUTH_FORM_BYTES } from "../src/pages.js";

const env = {
  HYPERDRIVE: { connectionString: "postgres://fake:fake@127.0.0.1:5432/fake" },
  BETTER_AUTH_URL: "http://localhost:8788",
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: "http://localhost:8787/mcp",
  DASHBOARD_URL: "http://127.0.0.1:5173",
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
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin");
    const html = await response.text();
    for (const copy of [
      "Welcome back",
      "Login with your Apple or Google account",
      "Login with Apple",
      "Login with Google",
      "Forgot your password?",
      "Terms of Service",
      "Privacy Policy",
      'href="/favicon.svg"',
    ])
      expect(html).toContain(copy);
  });

  it("serves the exact dashboard favicon", async () => {
    const response = await app.request("/favicon.svg", {}, env);
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(await response.text()).toBe(
      await readFile(
        new URL("../../control-panel/public/favicon.svg", import.meta.url),
        "utf8",
      ),
    );
  });

  it("rejects absent, null and foreign browser origins before Auth access", async () => {
    for (const path of ["/sign-in", "/sign-up", "/consent"]) {
      for (const origin of [
        undefined,
        "null",
        "https://sibling.example.invalid",
      ]) {
        const response = await app.request(
          path,
          {
            method: "POST",
            headers: origin === undefined ? {} : { Origin: origin },
            body: new URLSearchParams({ decision: "approve" }),
          },
          env,
        );
        expect(response.status).toBe(403);
      }
    }
  });

  it("bounds encoded OAuth form bytes before parsing or provider access", async () => {
    for (const path of ["/sign-in", "/sign-up", "/consent"]) {
      const response = await app.request(
        path,
        {
          method: "POST",
          headers: {
            Origin: "http://localhost:8788",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "x".repeat(MAX_OAUTH_FORM_BYTES + 1),
        },
        env,
      );
      expect(response.status).toBe(413);
    }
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

  it("rejects handoff foreign origins and oversized encoded bodies before DB access", async () => {
    for (const path of [
      "/dashboard/sign-in",
      "/dashboard/sign-up",
      "/dashboard-handoff/start",
      "/dashboard-handoff/redeem",
    ]) {
      const foreign = await app.request(
        path,
        {
          method: "POST",
          headers: {
            Origin: "https://p-example.vibeeasy.dev",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "intent=untrusted",
        },
        env,
      );
      expect(foreign.status).toBe(401);
      expect(foreign.headers.has("Set-Cookie")).toBe(false);
      const oversized = await app.request(
        path,
        {
          method: "POST",
          headers: {
            Origin: "http://localhost:8788",
            "Content-Type": "application/json",
          },
          body: "x".repeat(MAX_DASHBOARD_HANDOFF_BYTES + 1),
        },
        env,
      );
      expect(oversized.status).toBe(413);
      expect(oversized.headers.has("Set-Cookie")).toBe(false);
    }
  });
});
