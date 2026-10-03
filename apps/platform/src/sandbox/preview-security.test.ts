import {
  buildPreviewHost,
  formatProjectId,
  newUuidV7,
  parseProjectId,
} from "@vibeeasy/contracts";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  createPreviewToken,
  createWorkspaceToken,
} from "../ide/preview-token.js";
import { SandboxProxyHandler } from "./proxy.js";
import { getProjectSandbox } from "./runtime.js";
import type { WorkspaceStatusResult } from "./workspace.js";

vi.mock("./runtime.js", () => ({ getProjectSandbox: vi.fn() }));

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
    inspectRole: vi.fn(async () => ({ state: "running" })),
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

  it("strips platform and control cookies while forwarding application cookies", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        Cookie:
          "better-auth.session=abc123; __Host-ve_preview=xyz; ve_sandbox_token=xyz; app_cookie=hello; theme=dark",
      },
    });
    await handler.handleProxyRequest(sandbox, readyState, request, "/");
    const proxiedRequest = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxiedRequest.headers.get("Cookie")).toBe(
      "app_cookie=hello; theme=dark",
    );
  });

  it("omits Cookie header if only platform or control cookies were present", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/", {
      headers: {
        Cookie:
          "better-auth.session=abc123; __Host-ve_preview=xyz; ve_sandbox_token=xyz",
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
    expect(proxiedRequest.headers.get("x-vibeeasy-sandbox-proxy")).toBeNull();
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

  it("strips every visitor port selector and preserves a POST body and the full query", async () => {
    const sandbox = createMockSandbox();
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      new Request("https://p-project.vibeeasy.dev/save?a=1?b=2", {
        method: "POST",
        body: "desired state",
        headers: {
          "cf-container-target-port": "5174",
          "x-sandbox-port": "5174",
          "x-vibeeasy-sandbox-port": "5174",
          "content-type": "text/plain",
        },
      }),
      "/save?a=1?b=2",
    );
    expect(response.status).toBe(200);
    const request = sandbox.fetch.mock.lastCall?.[0];
    expect(request?.url).toBe("http://localhost:5173/save?a=1?b=2");
    expect(await request?.text()).toBe("desired state");
    for (const name of [
      "cf-container-target-port",
      "x-sandbox-port",
      "x-vibeeasy-sandbox-port",
    ])
      expect(request?.headers.has(name)).toBe(false);
    expect(sandbox.fetch).toHaveBeenCalledOnce();
    sandbox.fetch.mockRejectedValueOnce(new Error("lost write response"));
    expect(
      (
        await handler.handleProxyRequest(
          sandbox,
          readyState,
          new Request("https://p-project.vibeeasy.dev/save", {
            method: "DELETE",
          }),
          "/save",
        )
      ).status,
    ).toBe(503);
    expect(sandbox.fetch).toHaveBeenCalledTimes(2);
  });

  it("blocks upstream Set-Cookie for reserved control cookies and preserves multiple app cookies", async () => {
    const responseHeaders = new Headers();
    responseHeaders.append(
      "Set-Cookie",
      "__Host-ve_preview=malicious; Path=/; Secure; HttpOnly",
    );
    responseHeaders.append(
      "Set-Cookie",
      "ve_sandbox_token=malicious; Path=/; HttpOnly",
    );
    responseHeaders.append(
      "Set-Cookie",
      "ve_preview=malicious; Path=/; HttpOnly",
    );
    responseHeaders.append("Set-Cookie", "app_session=legit; Path=/app");
    responseHeaders.append("Set-Cookie", "theme=dark; Path=/");
    const sandbox = createMockSandbox("OK", responseHeaders);
    const request = new Request("http://sandbox.vibeeasy.dev/s/token/");
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      request,
      "/",
    );
    const cookies = response.headers.getSetCookie?.() ?? [];
    // Reserved cookies should be stripped
    expect(
      cookies.some((c) => c.toLowerCase().startsWith("__host-ve_preview=")),
    ).toBe(false);
    expect(
      cookies.some((c) => c.toLowerCase().startsWith("ve_sandbox_token=")),
    ).toBe(false);
    expect(cookies.some((c) => c.toLowerCase().startsWith("ve_preview="))).toBe(
      false,
    );
    // Multiple app cookies should remain individually distinct
    expect(cookies.some((c) => c.startsWith("app_session="))).toBe(true);
    expect(cookies.some((c) => c.startsWith("theme="))).toBe(true);
    expect(cookies.length).toBe(2);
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

  it("routes an upgrade once through the native preview method with a sanitized Vite handshake", async () => {
    const sandbox = createMockSandbox();
    const request = new Request("https://p-project.vibeeasy.dev/?token=app", {
      headers: {
        Upgrade: "websocket",
        Connection: "Upgrade",
        Origin: "https://p-project.vibeeasy.dev",
        "Sec-WebSocket-Protocol": "vite-hmr",
        "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==",
        "Sec-WebSocket-Version": "13",
        Authorization: "Bearer platform-secret",
        Cookie: "__Host-ve_preview=secret; better-auth.session=secret; app=ok",
        "x-vibeeasy-internal": "secret",
        "x-forwarded-host": "attacker.example",
        "cf-connecting-ip": "1.2.3.4",
      },
    });
    sandbox.fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      request,
      "/?token=app",
    );
    expect(response.status).toBe(503);
    expect(sandbox.fetch).toHaveBeenCalledTimes(1);
    const proxied = sandbox.fetch.mock.calls[0]?.[0] as Request;
    expect(proxied.url).toBe("http://localhost:5173/?token=app");
    expect(proxied.headers.get("Upgrade")).toBe("websocket");
    expect(proxied.headers.get("Connection")).toBe("Upgrade");
    expect(proxied.headers.get("Origin")).toBe(
      "https://p-project.vibeeasy.dev",
    );
    expect(proxied.headers.get("Sec-WebSocket-Protocol")).toBe("vite-hmr");
    expect(proxied.headers.get("Sec-WebSocket-Key")).toBe(
      "dGhlIHNhbXBsZSBub25jZQ==",
    );
    expect(proxied.headers.get("Authorization")).toBeNull();
    expect(proxied.headers.get("Cookie")).toBe("app=ok");
    expect(proxied.headers.get("x-vibeeasy-internal")).toBeNull();
    expect(proxied.headers.get("x-forwarded-host")).toBe(
      "p-project.vibeeasy.dev",
    );
    expect(proxied.headers.get("cf-connecting-ip")).toBeNull();
  });

  it("does not retry a failed WebSocket upgrade", async () => {
    const sandbox = createMockSandbox();
    sandbox.fetch.mockRejectedValueOnce(new Error("provider detail"));
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      new Request("https://p-project.vibeeasy.dev/", {
        headers: { Upgrade: "websocket", Connection: "Upgrade" },
      }),
      "/",
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("provider detail");
    expect(sandbox.fetch).toHaveBeenCalledTimes(1);
  });

  it("does not replay an application GET after an error response", async () => {
    const sandbox = createMockSandbox();
    sandbox.fetch
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response("ready", { status: 200 }));
    const response = await handler.handleProxyRequest(
      sandbox,
      readyState,
      new Request("https://p-project.vibeeasy.dev/src/App.tsx"),
      "/src/App.tsx",
    );
    expect(response.status).toBe(503);
    expect(sandbox.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("host-based routing", () => {
  // Import the app to test routing behavior
  let app: typeof import("../index.js").default;

  beforeAll(async () => {
    const mod = await import("../index.js");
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
    vi.mocked(getProjectSandbox).mockReturnValue(sandbox as never);
    const inspect = sandbox.inspectRole;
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
        "/@fs/workspace/project/src/main.tsx?import",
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
              Cookie: `ve_sandbox_token=${token}; better-auth.session=hidden`,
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
      expect(sandbox.fetch).toHaveBeenCalledTimes(paths.length + 2);
      expect(inspect).toHaveBeenCalledTimes(paths.length + 2);
    } finally {
      inspect.mockClear();
      vi.mocked(getProjectSandbox).mockReset();
    }
  });

  it("does not proxy missing or invalid preview credentials on either origin", async () => {
    vi.mocked(getProjectSandbox).mockClear();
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
    expect(getProjectSandbox).not.toHaveBeenCalled();
  });
});

describe("per-project preview origin authorization and cookie isolation (Task 68)", () => {
  let app: typeof import("../index.js").default;

  beforeAll(async () => {
    const mod = await import("../index.js");
    app = mod.default;
  });

  const env = {
    PREVIEW_BASE_HOST: "sandbox.vibeeasy.dev",
    SANDBOX_HOSTNAME: "sandbox.vibeeasy.dev",
    SANDBOX_ACCESS_SECRET: "preview-secret-at-least-thirty-two-bytes",
  };

  const projectA = formatProjectId(newUuidV7());
  const projectB = formatProjectId(newUuidV7());
  const hostA = buildPreviewHost(projectA, "sandbox.vibeeasy.dev");
  const hostB = buildPreviewHost(projectB, "sandbox.vibeeasy.dev");

  it("Project A token on Project A host succeeds, redirects cleanly, and sets host-only cookie", async () => {
    const sandbox = createMockSandbox();
    vi.mocked(getProjectSandbox).mockReturnValue(sandbox as never);
    const inspect = sandbox.inspectRole;

    try {
      const tokenA = await createPreviewToken(
        projectA,
        env.SANDBOX_ACCESS_SECRET,
      );

      // 1. Bootstrap request to /s/:token
      const bootstrapRes = await app.request(
        `https://${hostA}/s/${tokenA}`,
        {},
        env as never,
      );
      expect(bootstrapRes.status).toBe(302);
      expect(bootstrapRes.headers.get("Location")).toBe("/");
      expect(bootstrapRes.headers.get("Cache-Control")).toContain("no-store");
      expect(bootstrapRes.headers.get("Referrer-Policy")).toBe("no-referrer");

      const cookies = bootstrapRes.headers.getSetCookie();
      const controlCookie = cookies.find((c) =>
        c.startsWith("__Host-ve_preview="),
      );
      expect(controlCookie).toBeDefined();
      expect(controlCookie).toContain(`__Host-ve_preview=${tokenA}`);
      expect(controlCookie).toContain("HttpOnly");
      expect(controlCookie).toContain("Secure");
      expect(controlCookie).toContain("Path=/");
      expect(controlCookie).toContain("SameSite=Lax");
      expect(controlCookie).not.toContain("Domain=");

      // Runtime was NOT touched during bootstrap redirect
      expect(sandbox.fetch).not.toHaveBeenCalled();

      // 2. Subsequent navigation to clean URL / with the issued cookie
      const appRes = await app.request(
        `https://${hostA}/`,
        {
          headers: {
            Cookie: `__Host-ve_preview=${tokenA}; app_pref=dark; better-auth.session=platform_secret`,
            Authorization: "Bearer secret-platform-token",
          },
        },
        env as never,
      );
      expect(appRes.status).toBe(200);
      expect(getProjectSandbox).toHaveBeenCalledWith(
        expect.any(Object),
        parseProjectId(projectA),
      );

      // Verify proxy received the request, stripped platform credentials, and kept application cookie
      const proxied = sandbox.fetch.mock.lastCall?.[0] as Request;
      expect(proxied).toBeDefined();
      expect(proxied.headers.get("Authorization")).toBeNull();
      expect(proxied.headers.get("Cookie")).toBe("app_pref=dark");
      expect(proxied.headers.get("x-vibeeasy-sandbox-proxy")).toBeNull();
    } finally {
      inspect.mockClear();
      vi.mocked(getProjectSandbox).mockReset();
    }
  });

  it("Project A token on Project B host fails 404 before touching sandbox", async () => {
    vi.mocked(getProjectSandbox).mockClear();
    const tokenA = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
    );

    // Bootstrap attempt
    const res = await app.request(
      `https://${hostB}/s/${tokenA}`,
      {},
      env as never,
    );
    expect(res.status).toBe(404);
    expect(getProjectSandbox).not.toHaveBeenCalled();

    // Cookie attempt, including an HMR upgrade
    const cookieRes = await app.request(
      `https://${hostB}/`,
      {
        headers: {
          Cookie: `__Host-ve_preview=${tokenA}`,
          Upgrade: "websocket",
          Connection: "Upgrade",
        },
      },
      env as never,
    );
    expect(cookieRes.status).toBe(404);
    expect(getProjectSandbox).not.toHaveBeenCalled();
  });

  it("treats Vite's token query as application data after Project cookie authorization", async () => {
    const sandbox = createMockSandbox();
    vi.mocked(getProjectSandbox).mockReturnValue(sandbox as never);
    const inspect = sandbox.inspectRole;
    try {
      const tokenA = await createPreviewToken(
        projectA,
        env.SANDBOX_ACCESS_SECRET,
      );
      const missingCookie = await app.request(
        `https://${hostA}/?token=vite-hmr-token`,
        { headers: { Upgrade: "websocket", Connection: "Upgrade" } },
        env as never,
      );
      expect(missingCookie.status).toBe(404);
      expect(sandbox.fetch).not.toHaveBeenCalled();
      const response = await app.request(
        `https://${hostA}/?token=vite-hmr-token`,
        {
          headers: {
            Cookie: `__Host-ve_preview=${tokenA}`,
            Upgrade: "websocket",
            Connection: "Upgrade",
            "Sec-WebSocket-Protocol": "vite-hmr",
          },
        },
        env as never,
      );
      expect(response.status).toBe(503); // Mock upstream declines the upgrade.
      expect(sandbox.fetch).toHaveBeenCalledTimes(1);
      const request = sandbox.fetch.mock.lastCall?.[0] as Request;
      expect(request.url).toBe("http://localhost:5173/?token=vite-hmr-token");
      expect(request.headers.get("Cookie")).toBeNull();
    } finally {
      inspect.mockClear();
      vi.mocked(getProjectSandbox).mockReset();
    }
  });

  it("tampered, expired, or wrong-purpose tokens fail before sandbox lookup", async () => {
    vi.mocked(getProjectSandbox).mockClear();
    const tokenA = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
    );

    const tampered = `${tokenA}bad`;
    const expired = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
      {
        ttlSeconds: -10,
      },
    );
    const wrongPurpose = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
      {
        purpose: "export_bundle",
      },
    );

    for (const badToken of [tampered, expired, wrongPurpose]) {
      const bootstrapRes = await app.request(
        `https://${hostA}/s/${badToken}`,
        {},
        env as never,
      );
      expect(bootstrapRes.status).toBe(404);

      const cookieRes = await app.request(
        `https://${hostA}/dashboard`,
        {
          headers: {
            Cookie: `__Host-ve_preview=${badToken}`,
          },
        },
        env as never,
      );
      expect(cookieRes.status).toBe(404);
    }
    expect(getProjectSandbox).not.toHaveBeenCalled();
  });

  it("bootstrap via query param ?ve_token= redirects cleanly away from token", async () => {
    const tokenA = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
    );
    const res = await app.request(
      `https://${hostA}/dashboard?tab=logs&ve_token=${tokenA}`,
      {},
      env as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/dashboard?tab=logs");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(
      res.headers
        .getSetCookie()
        .some((c) => c.includes(`__Host-ve_preview=${tokenA}`)),
    ).toBe(true);
  });

  it("subpath bootstrap /s/:token/* redirects to clean subpath", async () => {
    const tokenA = await createPreviewToken(
      projectA,
      env.SANDBOX_ACCESS_SECRET,
    );
    const res = await app.request(
      `https://${hostA}/s/${tokenA}/settings/env?filter=all`,
      {},
      env as never,
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/settings/env?filter=all");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    expect(res.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(
      res.headers
        .getSetCookie()
        .some((c) => c.includes(`__Host-ve_preview=${tokenA}`)),
    ).toBe(true);
  });
});
