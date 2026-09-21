import { beforeAll, describe, expect, it, vi } from "vitest";
import { SandboxProxyHandler } from "../src/sandbox/proxy.js";
import type { WorkspaceStatusResult } from "../src/sandbox/workspace.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

const readyState: WorkspaceStatusResult = {
  status: "ready",
  branch: "vibeeasy/dev",
  head_sha: "a".repeat(40),
  dev_process_id: "proc-1",
  dev_process_pid: 1,
  dev_process_port: 5173,
};

function createMockSandbox(responseBody = "OK", responseHeaders?: Headers) {
  return {
    fetch: vi.fn(async (_request: Request): Promise<Response> => {
      const headers = responseHeaders ?? new Headers();
      headers.set("content-type", "text/html");
      return new Response(responseBody, { status: 200, headers });
    }),
  };
}

describe("preview proxy security", () => {
  const handler = new SandboxProxyHandler();

  it("strips Authorization header before proxying", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        Authorization: "Bearer secret-platform-token",
        "Content-Type": "text/html",
      },
    });
    await handler.handleProxyRequest(sandbox, readyState, request, "/");
    const proxiedRequest = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxiedRequest.headers.get("Authorization")).toBeNull();
  });

  it("strips all cookies before proxying", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        Cookie:
          "better-auth.session=abc123; ve_sandbox_token=xyz; app_cookie=hello",
      },
    });
    await handler.handleProxyRequest(sandbox, readyState, request, "/");
    const proxiedRequest = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxiedRequest.headers.get("Cookie")).toBeNull();
  });

  it("strips x-vibeeasy-* headers from inbound request", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        "x-vibeeasy-internal": "secret",
        "x-vibeeasy-debug": "true",
      },
    });
    await handler.handleProxyRequest(sandbox, readyState, request, "/");
    const proxiedRequest = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxiedRequest.headers.get("x-vibeeasy-internal")).toBeNull();
    expect(proxiedRequest.headers.get("x-vibeeasy-debug")).toBeNull();
    // But our own proxy headers should be set
    expect(proxiedRequest.headers.get("x-vibeeasy-sandbox-proxy")).toBe("1");
  });

  it("strips Cloudflare identity headers", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        "cf-connecting-ip": "1.2.3.4",
        "cf-ipcountry": "US",
        "true-client-ip": "1.2.3.4",
      },
    });
    await handler.handleProxyRequest(sandbox, readyState, request, "/");
    const proxiedRequest = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxiedRequest.headers.get("cf-connecting-ip")).toBeNull();
    expect(proxiedRequest.headers.get("cf-ipcountry")).toBeNull();
    expect(proxiedRequest.headers.get("true-client-ip")).toBeNull();
  });

  it("blocks upstream Set-Cookie for ve_sandbox_token", async () => {
    const responseHeaders = new Headers();
    responseHeaders.append(
      "Set-Cookie",
      "ve_sandbox_token=malicious; Path=/; HttpOnly",
    );
    responseHeaders.append("Set-Cookie", "app_session=legit; Path=/app");
    const sandbox = createMockSandbox("OK", responseHeaders);
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/");
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      request,
      "/",
    );
    const cookies = response.headers.getSetCookie?.() ?? [];
    // The reserved cookie should be stripped, but the app cookie should remain
    expect(cookies.some((c) => c.startsWith("ve_sandbox_token="))).toBe(false);
    expect(cookies.some((c) => c.startsWith("app_session="))).toBe(true);
  });

  it("returns 503 when workspace is not ready", async () => {
    const sandbox = createMockSandbox();
    const coldState: WorkspaceStatusResult = {
      ...readyState,
      status: "cold",
    };
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/");
    const response = await handler.handleProxyRequest(
      sandbox,
      coldState,
      request,
      "/",
    );
    expect(response.status).toBe(503);
    expect(sandbox.fetch).not.toHaveBeenCalled();
  });
});

describe("host-based routing", () => {
  // Import the app to test routing behavior
  let app: typeof import("../src/index.js").default;

  beforeAll(async () => {
    const mod = await import("../src/index.js");
    app = mod.default;
  });

  it("sandbox hostname only serves /s/:token/* routes", async () => {
    const response = await app.request(
      "http://sandbox.vibeeasy.dev/v1/apps",
      { method: "GET" },
      {
        SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
      } as never,
    );
    // Should 404 because /v1/apps doesn't exist on the sandbox app
    expect(response.status).toBe(404);
  });

  it("platform hostname does not serve /s/:token/* routes", async () => {
    const response = await app.request(
      "http://api.vibeeasy.dev/s/fake-token/",
      { method: "GET" },
      {
        SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
      } as never,
    );
    // Should 404 because /s/ routes don't exist on the api app
    expect(response.status).toBe(404);
  });

  it("health endpoint works on platform hostname", async () => {
    const response = await app.request(
      "http://api.vibeeasy.dev/health",
      { method: "GET" },
      {
        SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
      } as never,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "ok" });
  });
});
