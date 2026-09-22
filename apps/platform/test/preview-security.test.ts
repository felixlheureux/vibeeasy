import { getSandbox } from "@cloudflare/sandbox";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createWorkspaceToken } from "../src/ide/preview-token.js";
import { SandboxProxyHandler } from "../src/sandbox/proxy.js";
import type { WorkspaceStatusResult } from "../src/sandbox/workspace.js";
import { WorkspaceManager } from "../src/sandbox/workspace.js";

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

  const env = {
    SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
    SANDBOX_ACCESS_SECRET: "preview-secret-at-least-thirty-two-bytes",
  };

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

  it("routes signed preview entry and absolute asset, HMR, and SPA paths through its cookie", async () => {
    const sandbox = createMockSandbox();
    vi.mocked(getSandbox).mockReturnValue(sandbox as never);
    const inspect = vi
      .spyOn(WorkspaceManager.prototype, "inspect")
      .mockResolvedValue(readyState);
    try {
      const token = await createWorkspaceToken(
        "app-uuid",
        env.SANDBOX_ACCESS_SECRET,
      );
      const entry = await app.request(
        `https://sandbox.vibeeasy.dev/s/${token}/`,
        {},
        env as never,
      );
      expect(entry.status).toBe(200);
      const cookie = entry.headers
        .getSetCookie()
        .find((value) => value.startsWith("ve_sandbox_token="));
      expect(cookie).toContain(`ve_sandbox_token=${token}`);
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("Secure");
      const entryRequest = sandbox.fetch.mock.calls[0]?.[0];
      expect(entryRequest).toBeDefined();
      expect(new URL((entryRequest as Request).url).pathname).toBe("/");

      const paths = [
        "/@vite/client",
        "/@fs/workspace/app/src/main.tsx?import",
        "/src/main.tsx?t=123",
        "/node_modules/.vite/deps/react.js?v=abc",
        "/__vite_ping",
        "/dashboard/settings",
      ];
      for (const path of paths) {
        const response = await app.request(
          `https://sandbox.vibeeasy.dev${path}`,
          {
            headers: {
              Cookie: `ve_sandbox_token=${token}; app_session=hidden`,
              Authorization: "Bearer hidden",
            },
          },
          env as never,
        );
        expect(response.status).toBe(200);
        const proxied = sandbox.fetch.mock.lastCall?.[0] as Request;
        expect(
          `${new URL(proxied.url).pathname}${new URL(proxied.url).search}`,
        ).toBe(path);
        expect(proxied.headers.get("Cookie")).toBeNull();
        expect(proxied.headers.get("Authorization")).toBeNull();
        expect(response.headers.getSetCookie()).toEqual([]);
      }
      await app.request(
        "https://sandbox.vibeeasy.dev/",
        {
          headers: {
            Cookie: `ve_sandbox_token=${token}`,
            Upgrade: "websocket",
          },
        },
        env as never,
      );
      const upgradeRequest = sandbox.fetch.mock.lastCall?.[0];
      expect(upgradeRequest).toBeDefined();
      expect((upgradeRequest as Request).headers.get("Upgrade")).toBe(
        "websocket",
      );
      expect(inspect).toHaveBeenCalledTimes(paths.length + 2);
    } finally {
      inspect.mockRestore();
      vi.mocked(getSandbox).mockReset();
    }
  });

  it("does not proxy missing or invalid preview credentials on either origin", async () => {
    vi.mocked(getSandbox).mockClear();
    const token = await createWorkspaceToken(
      "app-uuid",
      env.SANDBOX_ACCESS_SECRET,
    );
    const urls = [
      ["https://sandbox.vibeeasy.dev/@vite/client", {}],
      [
        "https://sandbox.vibeeasy.dev/@vite/client",
        { headers: { Cookie: "ve_sandbox_token=invalid" } },
      ],
      [`https://sandbox.vibeeasy.dev/s/${token}tampered/`, {}],
      ["https://sandbox.vibeeasy.dev/s/invalid", {}],
      [
        "https://api.vibeeasy.dev/@vite/client",
        { headers: { Cookie: `ve_sandbox_token=${token}` } },
      ],
      [`https://api.vibeeasy.dev/s/${token}/`, {}],
    ] as const;
    for (const [url, init] of urls) {
      const response = await app.request(url, init, env as never);
      expect(response.status).toBe(404);
    }
    expect(getSandbox).not.toHaveBeenCalled();
  });
});
