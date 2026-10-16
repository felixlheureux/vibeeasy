import {
  type ErrorCode,
  errors,
  MAX_PROJECT_CREATION_REQUEST_BYTES,
  MAX_SIGN_IN_REQUEST_BYTES,
  newId,
  ProblemDetailsSchema,
} from "@vibeeasy/contracts";
import { describe, expect, it, vi } from "vitest";
import { handleControlPanel } from "./worker.js";

const dashboard = "https://dash.vibeeasy.dev";
const cookie =
  "better-auth.session_token=opaque; Path=/; HttpOnly; Secure; SameSite=Lax";

function environment(
  handler: (request: Request) => Response | Promise<Response>,
) {
  const fetch = vi.fn(async (request: Request) => handler(request));
  return {
    env: {
      DASHBOARD_URL: dashboard,
      PLATFORM_URL: "https://api-dev.vibeeasy.dev",
      PLATFORM: { fetch },
      ASSETS: { fetch: vi.fn(async () => new Response("<html></html>")) },
    },
    fetch,
  };
}

function post(path: string, origin = dashboard) {
  return new Request(`${dashboard}${path}`, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type":
        path === "/api/sign-out"
          ? "application/json"
          : "application/x-www-form-urlencoded",
    },
    body:
      path === "/api/sign-out"
        ? "{}"
        : "email=person%40example.com&password=secret",
  });
}

describe("dashboard session boundary", () => {
  it("requires fresh Platform authorization for every identity read", async () => {
    const { env, fetch } = environment((request) =>
      request.headers.get("Cookie") === "valid"
        ? Response.json({ authenticated: true, accountScope: "a".repeat(64) })
        : new Response(null, { status: 401 }),
    );
    const anonymous = await handleControlPanel(
      new Request(`${dashboard}/api/identity`),
      env,
    );
    expect(anonymous.status).toBe(401);
    const authenticated = await handleControlPanel(
      new Request(`${dashboard}/api/identity`, {
        headers: { Cookie: "valid" },
      }),
      env,
    );
    expect(authenticated.status).toBe(200);
    expect(await authenticated.json()).toEqual({
      authenticated: true,
      accountScope: "a".repeat(64),
    });
    const revoked = await handleControlPanel(
      new Request(`${dashboard}/api/identity`, {
        headers: { Cookie: "expired" },
      }),
      env,
    );
    expect(revoked.status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(revoked.headers.get("Cache-Control")).toBe("no-store");
  });

  it("does not convert failed sign-out into a logged-out state", async () => {
    const { env } = environment(() => new Response(null, { status: 503 }));
    expect((await handleControlPanel(post("/api/sign-out"), env)).status).toBe(
      503,
    );
  });

  it("reports an unavailable identity service without authenticating", async () => {
    const { env } = environment(() => {
      throw new Error("service unavailable");
    });
    const result = await handleControlPanel(
      new Request(`${dashboard}/api/identity`, {
        headers: { Cookie: "valid" },
      }),
      env,
    );
    expect(result.status).toBe(503);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
  });

  it("keeps identity permission failure distinct and rejects malformed success", async () => {
    const denied = environment(() => new Response(null, { status: 403 }));
    const forbidden = await handleControlPanel(
      new Request(`${dashboard}/api/identity`, {
        headers: { Cookie: "valid" },
      }),
      denied.env,
    );
    expect(forbidden.status).toBe(403);
    expect(((await forbidden.json()) as { code: string }).code).toBe(
      "auth.insufficient_scope",
    );
    const malformed = environment(() => Response.json({ authenticated: true }));
    const invalid = await handleControlPanel(
      new Request(`${dashboard}/api/identity`, {
        headers: { Cookie: "valid" },
      }),
      malformed.env,
    );
    expect(invalid.status).toBe(503);
  });
});

describe("dashboard Projects read adapter", () => {
  it("forwards explicit reads with only session credentials and preserves canonical errors", async () => {
    const id = newId("project");
    const { env, fetch } = environment(() =>
      Response.json(
        { code: "project.not_found" },
        {
          status: 404,
          headers: { "Set-Cookie": cookie, "X-Provider": "private" },
        },
      ),
    );
    const response = await handleControlPanel(
      new Request(`${dashboard}/api/projects/${id}`, {
        headers: {
          Cookie: "session",
          Authorization: "Bearer unwanted",
          "X-Actor": "untrusted",
        },
      }),
      env,
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "project.not_found" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(response.headers.has("X-Provider")).toBe(false);
    const forwarded = fetch.mock.calls[0]?.[0];
    expect(forwarded?.url).toBe(
      `https://api-dev.vibeeasy.dev/v1/projects/${id}`,
    );
    expect(forwarded?.headers.get("Cookie")).toBe("session");
    expect(forwarded?.headers.has("Authorization")).toBe(false);
    expect(forwarded?.headers.has("X-Actor")).toBe(false);
  });
  it("maps list filters and cursors, rejects malformed selectors and unauthorized creation", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    await handleControlPanel(
      new Request(`${dashboard}/api/projects?q=literal%25&cursor=opaque`),
      env,
    );
    expect(fetch.mock.calls[0]?.[0].url).toBe(
      "https://api-dev.vibeeasy.dev/v1/projects?q=literal%25&cursor=opaque",
    );
    expect(
      (
        await handleControlPanel(
          new Request(`${dashboard}/api/projects/prj_invalid`),
          env,
        )
      ).status,
    ).toBe(400);
    expect((await handleControlPanel(post("/api/projects"), env)).status).toBe(
      401,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it("maps passive workspace reads to Platform with only the current session cookie", async () => {
  const id = newId("project");
  const { env, fetch } = environment(() =>
    Response.json({
      workspace: { status: "ready" },
      development_process: { status: "not_running" },
      semantic_process: { status: "not_running" },
      compute: { status: "available" },
      source: { status: "ready" },
      command: { status: "idle" },
      observed_at: 123,
    }),
  );
  const response = await handleControlPanel(
    new Request(`${dashboard}/api/projects/${id}/workspace`, {
      headers: { Cookie: "session=valid", Authorization: "Bearer untrusted" },
    }),
    env,
  );
  expect(response.status).toBe(200);
  const forwarded = fetch.mock.calls[0]?.[0];
  expect(forwarded?.url).toBe(
    `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace`,
  );
  expect(forwarded?.method).toBe("GET");
  expect(forwarded?.headers.get("Cookie")).toBe("session=valid");
  expect(forwarded?.headers.get("Authorization")).toBeNull();
  expect(forwarded?.headers.get("Origin")).toBeNull();
  expect(fetch).toHaveBeenCalledOnce();
});

it.each(["preview-url", "preview-start"])(
  "leaves stale %s calls absent for every credential shape",
  async (operation) => {
    const id = newId("project");
    const { env, fetch } = environment(() => {
      throw Error("No forwarding for absent routes");
    });
    for (const method of ["GET", "POST"])
      for (const headers of Array.of<Record<string, string>>(
        {},
        { Cookie: "session=valid", Origin: dashboard },
        { Authorization: "Bearer untrusted" },
        {
          Cookie: "session=valid",
          Authorization: "Bearer untrusted",
          Origin: dashboard,
        },
        {
          Cookie: "session=valid",
          Origin: "https://foreign.invalid",
          "Sec-Fetch-Site": "cross-site",
        },
      )) {
        const response = await handleControlPanel(
          new Request(
            `${dashboard}/api/projects/${id}/workspace/${operation}`,
            { method, headers: new Headers(headers) },
          ),
          env,
        );
        expect(response.status).toBe(404);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
      }
    expect(fetch).not.toHaveBeenCalled();
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  },
);

describe("SPA credential mutations", () => {
  function credentials(operation: string, overrides: RequestInit = {}) {
    return new Request(`${dashboard}/api/${operation}`, {
      method: "POST",
      headers: { Origin: dashboard, "Content-Type": "application/json" },
      body:
        operation === "sign-out"
          ? "{}"
          : JSON.stringify({
              email: "person@example.com",
              password: " unchanged password ",
            }),
      ...overrides,
    });
  }
  it.each(["sign-in", "sign-up", "sign-out"])(
    "returns checked cookies and no auth JSON or redirect for %s",
    async (operation) => {
      const { env, fetch } = environment(() =>
        Response.json(
          { token: "secret" },
          { headers: { "Set-Cookie": cookie } },
        ),
      );
      const response = await handleControlPanel(credentials(operation), env);
      expect(response.status).toBe(204);
      expect(response.headers.get("Set-Cookie")).toBe(cookie);
      expect(response.headers.has("Location")).toBe(false);
      expect(await response.text()).toBe("");
      const forwarded = fetch.mock.calls[0]?.[0];
      expect(new URL(forwarded?.url ?? "").pathname).toBe(
        `/session/${operation}`,
      );
      expect(await forwarded?.json()).toEqual(
        operation === "sign-out"
          ? {}
          : { email: "person@example.com", password: " unchanged password " },
      );
    },
  );
  it("forwards the invitation signup field without echoing Auth errors", async () => {
    const token = "vbe_beta_test-invitation";
    const { env, fetch } = environment(() =>
      Response.json({ error: token }, { status: 401 }),
    );
    const response = await handleControlPanel(
      credentials("sign-up", {
        body: JSON.stringify({
          email: "friend@example.com",
          password: "ValidPassword123!",
          invite_token: token,
        }),
      }),
      env,
    );
    expect(await fetch.mock.calls[0]?.[0]?.json()).toMatchObject({
      invite_token: token,
    });
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain(token);
  });
  it.each(["sign-in", "sign-up", "sign-out"])(
    "rejects foreign Origin and fetch metadata before %s",
    async (operation) => {
      const { env, fetch } = environment(() => new Response(null));
      for (const headers of [
        { Origin: "https://attacker.invalid" },
        { Origin: dashboard, "Sec-Fetch-Site": "cross-site" },
        { Origin: dashboard, "Sec-Fetch-Site": "same-site" },
        {},
      ]) {
        expect(
          (await handleControlPanel(credentials(operation, { headers }), env))
            .status,
        ).toBe(403);
      }
      expect(fetch).not.toHaveBeenCalled();
    },
  );
  it("bounds and validates credentials before upstream work", async () => {
    const { env, fetch } = environment(() => new Response(null));
    for (const operation of ["sign-in", "sign-up"])
      for (const body of [
        "{",
        JSON.stringify({ email: "invalid", password: "secret" }),
        JSON.stringify({
          email: "person@example.com",
          password: "x".repeat(MAX_SIGN_IN_REQUEST_BYTES),
        }),
      ]) {
        expect(
          (await handleControlPanel(credentials(operation, { body }), env))
            .status,
        ).toBe(400);
      }
    expect(
      (
        await handleControlPanel(
          credentials("sign-up", {
            body: JSON.stringify({
              email: "person@example.com",
              password: "short",
            }),
          }),
          env,
        )
      ).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("fails closed on unsafe or malformed cookies and discards upstream failure secrets", async () => {
    for (const unsafe of [
      `${cookie}; Domain=.vibeeasy.dev`,
      `${cookie}; Domain`,
      cookie.replace("HttpOnly; ", ""),
      cookie.replace("Secure; ", ""),
      `${cookie}; Path=/evil`,
      cookie.replace("HttpOnly", "HttpOnly=yes"),
      cookie.replace("Path=/", "Path=/other"),
      "malformed",
      "",
    ]) {
      const { env } = environment(
        () =>
          new Response("secret", {
            headers: unsafe ? { "Set-Cookie": unsafe } : {},
          }),
      );
      const response = await handleControlPanel(credentials("sign-in"), env);
      expect(response.status).toBe(503);
      expect(response.headers.has("Set-Cookie")).toBe(false);
      expect(await response.text()).not.toContain("secret");
    }
    const { env } = environment(
      () =>
        new Response("provider-secret", {
          status: 401,
          headers: { "Set-Cookie": cookie },
        }),
    );
    const response = await handleControlPanel(credentials("sign-in"), env);
    expect(response.status).toBe(401);
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(await response.text()).not.toContain("provider-secret");
  });
});

it("does not expose workspace startup to the dashboard", async () => {
  const id = newId("project");
  const { env, fetch } = environment(() => Response.json({}));
  for (const method of ["GET", "POST"]) {
    const result = await handleControlPanel(
      new Request(`${dashboard}/api/projects/${id}/workspace/ensure`, {
        method,
      }),
      env,
    );
    expect(result.status).toBe(404);
  }
  expect(fetch).not.toHaveBeenCalled();
});

describe("dashboard deployment observation adapter", () => {
  it("streams explicit reads with scoped selectors, cursor and only session headers", async () => {
    const projectId = newId("project"),
      deploymentId = newId("deployment");
    const { env, fetch } = environment(() =>
      Response.json(
        { safe: true },
        { headers: { "Set-Cookie": cookie, "X-Provider": "private" } },
      ),
    );
    for (const path of [
      `/api/projects/${projectId}/production`,
      `/api/projects/${projectId}/deployments?cursor=opaque`,
      `/api/projects/${projectId}/deployments/${deploymentId}`,
    ]) {
      const result = await handleControlPanel(
        new Request(`${dashboard}${path}`, {
          headers: {
            Cookie: cookie,
            Authorization: "not-forwarded",
            "X-Internal": "private",
          },
        }),
        env,
      );
      expect(result.status).toBe(200);
      expect(result.headers.get("Cache-Control")).toBe("no-store");
      expect(result.headers.has("Set-Cookie")).toBe(false);
      expect(result.headers.has("X-Provider")).toBe(false);
      expect(await result.json()).toEqual({ safe: true });
      const forwarded = fetch.mock.calls.at(-1)?.[0];
      expect(forwarded?.url).toBe(
        `https://api-dev.vibeeasy.dev/v1${path.slice(4)}`,
      );
      const names: string[] = [];
      forwarded?.headers.forEach((_, name) => {
        names.push(name);
      });
      expect(names.sort()).toEqual(["accept", "cookie", "operation-id"]);
    }
  });
  it("rejects malformed selectors and exposes no deployment mutations", async () => {
    const projectId = newId("project"),
      deploymentId = newId("deployment");
    const { env, fetch } = environment(() => Response.json({}));
    for (const path of [
      `/api/projects/invalid/production`,
      `/api/projects/${projectId}/deployments/${projectId}`,
    ]) {
      expect(
        (await handleControlPanel(new Request(`${dashboard}${path}`), env))
          .status,
      ).toBe(400);
    }
    for (const path of [
      `/api/projects/${projectId}/production`,
      `/api/projects/${projectId}/deployments`,
      `/api/projects/${projectId}/deployments/${deploymentId}`,
      `/api/projects/${projectId}/deployments/${deploymentId}/retry`,
      `/api/projects/${projectId}/deployments/${deploymentId}/cancel`,
    ]) {
      expect(
        (
          await handleControlPanel(
            new Request(`${dashboard}${path}`, { method: "POST" }),
            env,
          )
        ).status,
      ).toBe(404);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});

it("forbids document frames after hosted preview retirement", async () => {
  const { env } = environment(() => new Response(null));
  const response = await handleControlPanel(
    new Request(`${dashboard}/projects/${newId("project")}`),
    env,
  );
  expect(response.headers.get("Content-Security-Policy")).toContain(
    "frame-src 'none';",
  );
  expect(response.headers.get("Content-Security-Policy")).toContain(
    "frame-ancestors 'none'",
  );
});

describe("dashboard account read adapter", () => {
  it("maps only the exact account read, strips internal data and forwards only the session", async () => {
    const { env, fetch } = environment(() =>
      Response.json(
        { email: "person@example.com", userId: "internal", session: "secret" },
        {
          headers: {
            "Set-Cookie": cookie,
            "X-Provider": "private",
            "Cache-Control": "public",
          },
        },
      ),
    );
    const response = await handleControlPanel(
      new Request(`${dashboard}/api/account?ignored=value`, {
        headers: {
          Cookie: "session",
          Authorization: "Bearer unwanted",
          "X-Actor": "forged",
        },
      }),
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: "person@example.com" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(response.headers.has("X-Provider")).toBe(false);
    const forwarded = fetch.mock.calls[0]?.[0];
    expect(forwarded?.url).toBe(
      "https://api-dev.vibeeasy.dev/v1/control-panel/account",
    );
    const headerNames: string[] = [];
    forwarded?.headers.forEach((_value, key) => {
      headerNames.push(key);
    });
    expect(headerNames).toEqual(["cookie", "operation-id"]);
    for (const path of ["/api/account/other", "/api/account"]) {
      expect(
        (
          await handleControlPanel(
            new Request(`${dashboard}${path}`, {
              method: path.endsWith("other") ? "GET" : "POST",
            }),
            env,
          )
        ).status,
      ).toBe(404);
    }
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([401, 403, 503])(
    "preserves private safe failure %s",
    async (status) => {
      const { env } = environment(
        () => new Response("private-provider-data", { status }),
      );
      const response = await handleControlPanel(
        new Request(`${dashboard}/api/account`),
        env,
      );
      expect(response.status).toBe(status);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.text()).not.toContain("private-provider-data");
    },
  );
  it.each([
    { email: "bad" },
    { userId: "internal" },
    { email: "person@example.com", padding: "x".repeat(2048) },
  ])("rejects invalid or oversized account responses", async (body) => {
    const { env } = environment(() => Response.json(body));
    const response = await handleControlPanel(
      new Request(`${dashboard}/api/account`),
      env,
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("person@example.com");
  });
});

describe("dashboard security transport", () => {
  const password = {
    current_password: " old bytes ",
    new_password: " new bytes ",
  };
  const securityRequest = (
    operation: string,
    input: unknown,
    extra: Record<string, string> = {},
  ) =>
    new Request(`${dashboard}/api/account/${operation}`, {
      method: "POST",
      headers: {
        Origin: dashboard,
        "Content-Type": "application/json",
        Cookie: "session=private",
        ...extra,
      },
      body: JSON.stringify(input),
    });
  it("maps only exact operations and projects rotation or cookie-free success", async () => {
    for (const [operation, input] of [
      ["change-password", password],
      ["revoke-other-sessions", {}],
    ] as const) {
      const { env, fetch } = environment(
        () =>
          new Response(null, {
            status: 204,
            headers:
              operation === "change-password" ? { "Set-Cookie": cookie } : {},
          }),
      );
      const response = await handleControlPanel(
        securityRequest(operation, input, {
          Authorization: "Bearer ignored",
          "X-Actor": "ignored",
        }),
        env,
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const upstream = fetch.mock.calls[0]?.[0];
      expect(upstream?.url).toBe(
        `https://api-dev.vibeeasy.dev/session/${operation}`,
      );
      expect(upstream?.headers.get("Origin")).toBe(
        "https://api-dev.vibeeasy.dev",
      );
      expect(upstream?.headers.get("Authorization")).toBeNull();
      expect(upstream?.headers.get("X-Actor")).toBeNull();
      expect(await upstream?.json()).toEqual(input);
    }
  });
  it("rejects forged origins/headers, malformed credentials and arbitrary session selectors before Platform", async () => {
    const { env, fetch } = environment(
      () => new Response(null, { status: 204 }),
    );
    for (const operation of ["change-password", "revoke-other-sessions"]) {
      const input = operation === "change-password" ? password : {};
      for (const extra of [
        { Origin: "https://evil.example" },
        {
          Origin: "https://prj-example.preview.vibeeasy.dev",
          "Sec-Fetch-Site": "same-site",
        },
        { "Sec-Fetch-Site": "cross-site" },
      ]) {
        expect(
          (
            await handleControlPanel(
              securityRequest(operation, input, extra),
              env,
            )
          ).status,
        ).toBe(403);
      }
      expect(
        (
          await handleControlPanel(
            securityRequest(operation, { ...input, token: "private" }),
            env,
          )
        ).status,
      ).toBe(400);
      expect(
        (
          await handleControlPanel(
            new Request(`${dashboard}/api/account/${operation}`),
            env,
          )
        ).status,
      ).toBe(404);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("redacts rejection bodies and preserves password validation separately from session expiry", async () => {
    for (const [status, expected] of [
      [400, 400],
      [401, 401],
      [500, 503],
    ] as const) {
      const { env } = environment(
        () => new Response("credential/session secret", { status }),
      );
      const response = await handleControlPanel(
        securityRequest("change-password", password),
        env,
      );
      expect(response.status).toBe(expected);
      const body = await response.text();
      expect(body).not.toContain("secret");
      if (status === 500)
        expect(JSON.parse(body)).toMatchObject({
          code: "auth.outcome_unknown",
          retry: "inspect_first",
        });
    }
    for (const headers of [
      {},
      {
        "Set-Cookie":
          "session=private; Domain=.vibeeasy.dev; HttpOnly; Path=/; Secure; SameSite=Lax",
      },
    ]) {
      const { env } = environment(
        () => new Response(null, { status: 204, headers }),
      );
      expect(
        (
          await handleControlPanel(
            securityRequest("change-password", password),
            env,
          )
        ).status,
      ).toBe(503);
    }
  });
});

it("maps only database enable POST with same-origin admission and stripped transport headers", async () => {
  const id = newId("project");
  const path = `/api/projects/${id}/database/enable`;
  const { env, fetch } = environment(async (request) => {
    expect(new URL(request.url).pathname).toBe(
      `/v1/projects/${id}/database/enable`,
    );
    expect(request.method).toBe("POST");
    expect(await request.json()).toEqual({});
    expect(request.headers.get("Cookie")).toBe("session");
    expect(request.headers.get("Authorization")).toBeNull();
    return Response.json(
      { database_enabled: true },
      { headers: { "Set-Cookie": cookie, "X-Provider": "private" } },
    );
  });
  function enable(
    origin = dashboard,
    body = "{}",
    suffix = "",
    method = "POST",
  ) {
    return new Request(`${dashboard}${path}${suffix}`, {
      method,
      headers: {
        Origin: origin,
        Cookie: "session",
        Authorization: "Bearer private",
        "Content-Type": "application/json",
      },
      ...(method === "POST" ? { body } : {}),
    });
  }
  expect(
    (await handleControlPanel(enable("https://attacker.invalid"), env)).status,
  ).toBe(403);
  expect(
    (await handleControlPanel(enable(dashboard, '{"approved":true}'), env))
      .status,
  ).toBe(400);
  expect(
    (await handleControlPanel(enable(dashboard, "{}", "?option=true"), env))
      .status,
  ).toBe(400);
  expect(
    (await handleControlPanel(enable(dashboard, "{}", "", "GET"), env)).status,
  ).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
  const result = await handleControlPanel(enable(), env);
  expect(result.status).toBe(200);
  expect(result.headers.get("Set-Cookie")).toBeNull();
  expect(result.headers.get("X-Provider")).toBeNull();
  expect(result.headers.get("Cache-Control")).toBe("no-store");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("preserves inspection-first uncertainty when the enable service response is lost", async () => {
  const { env } = environment(() => {
    throw new Error("lost response");
  });
  const response = await handleControlPanel(
    new Request(
      `${dashboard}/api/projects/${newId("project")}/database/enable`,
      {
        method: "POST",
        headers: { Origin: dashboard, "Content-Type": "application/json" },
        body: "{}",
      },
    ),
    env,
  );
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    code: "internal.unexpected",
    retry: "inspect_first",
  });
});

describe("retired dashboard Project Accounts transport", () => {
  const id = newId("project");
  it.each(["working", "live", "invalid"])(
    "rejects stale %s URLs without invoking Platform or assets",
    async (target) => {
      const secret = "synthetic pending password";
      const { env, fetch } = environment(() => {
        throw new Error("must not forward");
      });
      for (const suffix of ["", "/first-user", "/reset-password", "/other"]) {
        for (const method of ["GET", "POST", "PUT"]) {
          for (const caller of ["anonymous", "session", "foreign"]) {
            const response = await handleControlPanel(
              new Request(
                `${dashboard}/api/projects/${id}/accounts/${target}${suffix}`,
                {
                  method,
                  headers: {
                    Origin:
                      caller === "foreign" ? "https://foreign.test" : dashboard,
                    ...(caller === "session"
                      ? { Cookie: "__Secure-better-auth.session_token=opaque" }
                      : {}),
                    "Content-Type": "application/json",
                  },
                  ...(method === "GET"
                    ? {}
                    : { body: JSON.stringify({ password: secret }) }),
                },
              ),
              env,
            );
            expect(response.status).toBe(404);
            expect(response.headers.get("Cache-Control")).toBe("no-store");
            expect(response.headers.get("Location")).toBeNull();
            expect(response.headers.get("Set-Cookie")).toBeNull();
            expect(await response.text()).not.toContain(secret);
          }
        }
      }
      expect(fetch).not.toHaveBeenCalled();
      expect(env.ASSETS.fetch).not.toHaveBeenCalled();
    },
  );
});

describe("dashboard Project creation BFF", () => {
  function headerRecord(headers: Headers) {
    const record: Record<string, string> = {};
    headers.forEach((value, key) => {
      record[key] = value;
    });
    return record;
  }
  const input = {
    name: "My Basic",
    template: "basic",
    database_enabled: false,
  };
  function creation(
    body: unknown = input,
    headers: Record<string, string> = {},
    search = "",
  ) {
    return new Request(`${dashboard}/api/projects${search}`, {
      method: "POST",
      headers: {
        Origin: dashboard,
        "Sec-Fetch-Site": "same-origin",
        Cookie: "valid",
        "Content-Type": "application/json",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  }
  it("maps one exact session creation path and discards delegation/provider headers", async () => {
    const { env, fetch } = environment(async (request) => {
      expect(request.url).toBe(
        "https://api-dev.vibeeasy.dev/v1/control-panel/projects",
      );
      expect(request.method).toBe("POST");
      expect(await request.json()).toEqual(input);
      expect(headerRecord(request.headers)).toEqual({
        accept: "application/json",
        "content-type": "application/json",
        cookie: "valid",
        origin: "https://api-dev.vibeeasy.dev",
        "sec-fetch-site": "same-origin",
        "operation-id": expect.stringMatching(/^[a-f0-9-]{36}$/),
      });
      return Response.json(
        { id: "project-result" },
        {
          status: 201,
          headers: {
            "Set-Cookie": "provider=secret",
            "X-Provider": "secret",
            "Operation-Id": "internal",
            Location: "https://provider.example",
          },
        },
      );
    });
    const response = await handleControlPanel(
      creation(input, {
        Authorization: "Bearer oauth",
        "Idempotency-Key": "ignored",
        "X-Caller-Type": "human",
      }),
      env,
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: "project-result" });
    expect(headerRecord(response.headers)).toEqual({
      "cache-control": "no-store",
      "content-type": "application/json",
      "x-content-type-options": "nosniff",
    });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("rejects cross-origin, same-site and missing-origin requests without forwarding", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    for (const headers of [
      { Origin: "https://attacker.example" },
      { "Sec-Fetch-Site": "same-site" },
      { "Sec-Fetch-Site": "cross-site" },
      { Origin: "" },
    ]) {
      expect(
        (await handleControlPanel(creation(input, headers), env)).status,
      ).toBe(403);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects bearer-only authority and invalid/extra/missing input before Platform", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    expect(
      (
        await handleControlPanel(
          creation(input, { Cookie: "", Authorization: "Bearer oauth" }),
          env,
        )
      ).status,
    ).toBe(401);
    for (const body of [
      { name: "Missing template", database_enabled: false },
      { name: "Missing selection", template: "basic" },
      { ...input, idea: "browser local" },
      { ...input, idempotency_key: "no" },
      { ...input, template: "starter" },
      { ...input, accounts_enabled: true },
      { ...input, database_enabled: "false" },
      "{broken",
      "a".repeat(MAX_PROJECT_CREATION_REQUEST_BYTES + 1),
    ])
      expect((await handleControlPanel(creation(body), env)).status).toBe(400);
    expect(
      (await handleControlPanel(creation(input, {}, "?idea=local"), env))
        .status,
    ).toBe(400);
    expect(
      (
        await handleControlPanel(
          creation(input, { "Content-Type": "text/plain" }),
          env,
        )
      ).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("bounds a streamed body even with a misleading Content-Length", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    const request = new Request(`${dashboard}/api/projects`, {
      method: "POST",
      headers: {
        Origin: dashboard,
        Cookie: "valid",
        "Content-Type": "application/json",
        "Content-Length": "1",
      },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              JSON.stringify({
                ...input,
                padding: "a".repeat(MAX_PROJECT_CREATION_REQUEST_BYTES + 1),
              }),
            ),
          );
          controller.close();
        },
      }),
      duplex: "half",
    } as RequestInit);
    expect((await handleControlPanel(request, env)).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps failed and unknown admission distinct, without automatically retrying", async () => {
    const denied = environment(() =>
      Response.json({ code: "project.quota_exceeded" }, { status: 409 }),
    );
    const response = await handleControlPanel(creation(), denied.env);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ code: "project.quota_exceeded" });
    const lost = environment(() => {
      throw new Error("unknown commit");
    });
    const unknown = await handleControlPanel(creation(), lost.env);
    expect(await unknown.json()).toMatchObject({ retry: "inspect_first" });
    expect(lost.fetch).toHaveBeenCalledOnce();
  });
});

describe("dashboard creation catalog BFF", () => {
  it("maps only the exact session read, strips authority/provider headers and preserves no-store", async () => {
    const { env, fetch } = environment((request) => {
      expect(request.url).toBe(
        "https://api-dev.vibeeasy.dev/v1/control-panel/project-creation",
      );
      expect(request.method).toBe("GET");
      const headerNames: string[] = [];
      request.headers.forEach((_, name) => {
        headerNames.push(name);
      });
      expect(headerNames.sort()).toEqual(["accept", "cookie", "operation-id"]);
      expect(request.headers.get("Cookie")).toBe("human-session");
      return Response.json(
        { templates: [] },
        {
          headers: { "Set-Cookie": "provider=secret", "X-Provider": "private" },
        },
      );
    });
    const result = await handleControlPanel(
      new Request(`${dashboard}/api/project-creation`, {
        headers: {
          Cookie: "human-session",
          Authorization: "Bearer ignored",
          "X-Provider": "private",
        },
      }),
      env,
    );
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ templates: [] });
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(result.headers.get("Set-Cookie")).toBeNull();
    expect(result.headers.get("X-Provider")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("rejects missing sessions and search framing before contacting Platform", async () => {
    const { env, fetch } = environment(() => Response.json({ templates: [] }));
    expect(
      (
        await handleControlPanel(
          new Request(`${dashboard}/api/project-creation`),
          env,
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handleControlPanel(
          new Request(`${dashboard}/api/project-creation?idea=private`, {
            headers: { Cookie: "human" },
          }),
          env,
        )
      ).status,
    ).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("retains safe provider failure without exposing its exception", async () => {
    const { env } = environment(() => {
      throw new Error("private provider failure");
    });
    const result = await handleControlPanel(
      new Request(`${dashboard}/api/project-creation`, {
        headers: { Cookie: "human" },
      }),
      env,
    );
    expect(result.status).toBe(500);
    expect(await result.text()).not.toContain("private provider failure");
  });
});

describe("private source archive BFF", () => {
  const id = newId("project");
  const path = `/api/projects/${id}/source-archive`;
  it("streams only safe archive headers and cookie, forwarding cancellation", async () => {
    const cancelled = vi.fn();
    const { env, fetch } = environment((request) => {
      expect(new URL(request.url).pathname).toBe(
        `/v1/control-panel/projects/${id}/source-archive`,
      );
      const names: string[] = [];
      request.headers.forEach((_value, name) => {
        names.push(name);
      });
      expect(names.sort()).toEqual(["accept", "cookie", "operation-id"]);
      return new Response(new ReadableStream({ cancel: cancelled }), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Length": "20",
          "X-VibeEasy-Source-Size": "20",
          "X-VibeEasy-Source-SHA256": "a".repeat(64),
          "X-VibeEasy-Source-Commit": "b".repeat(40),
          "Set-Cookie": "secret=value",
          ETag: "provider-key",
          "Content-Encoding": "zstd",
          Location: "https://private.invalid",
        },
      });
    });
    const controller = new AbortController();
    const result = await handleControlPanel(
      new Request(`${dashboard}${path}`, {
        headers: { Cookie: "valid", "Sec-Fetch-Site": "same-origin" },
        signal: controller.signal,
      }),
      env,
    );
    expect(result.status).toBe(200);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    const names: string[] = [];
    result.headers.forEach((_value, name) => {
      names.push(name);
    });
    expect(names.sort()).toEqual([
      "cache-control",
      "content-length",
      "content-type",
      "x-content-type-options",
      "x-vibeeasy-source-commit",
      "x-vibeeasy-source-sha256",
      "x-vibeeasy-source-size",
    ]);
    controller.abort();
    expect(fetch.mock.calls[0]?.[0].signal.aborted).toBe(true);
    await result.body?.cancel();
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
  it.each([
    { Authorization: "Bearer token" },
    { Cookie: "valid", Authorization: "Bearer token", Origin: dashboard },
    { Cookie: "valid", Origin: "https://foreign.invalid" },
    { Cookie: "valid", "Sec-Fetch-Site": "cross-site" },
    { Cookie: "valid" },
  ])("rejects unsafe credentials/framing %j", async (headers) => {
    const { env, fetch } = environment(() => new Response("secret"));
    const result = await handleControlPanel(
      new Request(`${dashboard}${path}`, { headers }),
      env,
    );
    expect([401, 403]).toContain(result.status);
    expect(fetch).not.toHaveBeenCalled();
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
  });
  it.each([401, 403, 404, 409, 413, 500, 302])(
    "replaces upstream %s with safe bounded errors",
    async (status) => {
      const { env } = environment(
        () => new Response("private provider details", { status }),
      );
      const result = await handleControlPanel(
        new Request(`${dashboard}${path}`, {
          headers: { Cookie: "valid", Origin: dashboard },
        }),
        env,
      );
      expect(result.ok).toBe(false);
      expect(await result.text()).not.toContain("private provider details");
    },
  );
  it.each([`/api/projects/prj_bad/source-archive`, `${path}?key=private`])(
    "rejects invalid selector/query %s",
    async (invalid) => {
      const { env, fetch } = environment(() => new Response("secret"));
      expect(
        (
          await handleControlPanel(
            new Request(`${dashboard}${invalid}`, {
              headers: { Cookie: "valid", Origin: dashboard },
            }),
            env,
          )
        ).status,
      ).toBe(400);
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});

describe("BFF accountable failure diagnostics", () => {
  const project = newId("project");
  const input = {
    name: "private-project-intent",
    template: "basic",
    database_enabled: false,
  };
  function request(path: string, body?: unknown) {
    return new Request(`${dashboard}${path}`, {
      ...(body === undefined
        ? {}
        : { method: "POST", body: JSON.stringify(body) }),
      headers: {
        Origin: dashboard,
        Cookie: "session=private-cookie",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
    });
  }
  function canonical(code: ErrorCode) {
    const definition = errors[code];
    return {
      type: `https://vibeeasy.dev/problems/${code}`,
      status: definition.status,
      code,
      title: definition.title,
      detail: definition.detail,
      retry: definition.retry,
      ...("next_action" in definition
        ? { next_action: definition.next_action }
        : {}),
      error_id: crypto.randomUUID(),
      operation_id: crypto.randomUUID(),
      request_id: newId("request"),
    };
  }
  it.each([
    "/api/identity",
    "/api/projects",
    `/api/projects/${project}/source-archive`,
  ])(
    "retains actual read transport cause and emitted reference at %s",
    async (path) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const { env, fetch } = environment(() => {
        throw Object.assign(
          new Error(
            "distinct binding connection refused at https://private.example/path?sig=private-query token=private-token",
            { cause: new TypeError("underlying channel disconnected") },
          ),
          { code: "ECONNRESET", status: 503 },
        );
      });
      try {
        const response = await handleControlPanel(request(path), env);
        const body = ProblemDetailsSchema.parse(await response.json());
        expect(log).toHaveBeenCalledOnce();
        expect(fetch).toHaveBeenCalledOnce();
        const record = log.mock.calls[0]?.[0] as Record<string, unknown>;
        expect(record).toMatchObject({
          event: "dashboard.bff_failure",
          error_id: body.error_id,
          request_id: body.request_id,
          operation_id: body.operation_id,
        });
        expect(body.error_id).toBeTruthy();
        expect(response.headers.get("Request-Id")).toBe(body.request_id);
        expect(response.headers.get("Operation-Id")).toBe(body.operation_id);
        expect(fetch.mock.calls[0]?.[0].headers.get("Operation-Id")).toBe(
          body.operation_id,
        );
        const graph = JSON.stringify(record.exception);
        expect(graph).toContain("distinct binding connection refused");
        expect(graph).toContain("underlying channel disconnected");
        expect(graph).toContain("ECONNRESET");
        expect(graph).toContain("worker.test.ts");
        expect(graph).not.toMatch(
          /private-query|private-token|private-cookie|private.example/,
        );
        expect(JSON.stringify(body)).not.toContain("distinct binding");
      } finally {
        log.mockRestore();
      }
    },
  );
  it.each([
    "/api/projects",
    "/api/identity",
    `/api/projects/${project}/source-archive`,
    "/api/account/change-password",
  ])(
    "preserves canonical upstream identity without a second local event at %s",
    async (path) => {
      const upstream = canonical(
        path.includes("change-password")
          ? "auth.outcome_unknown"
          : "source.unavailable",
      );
      const { env } = environment(() =>
        Response.json(upstream, {
          status: upstream.status,
          headers: {
            "Content-Type": "application/problem+json",
            "Request-Id": upstream.request_id,
            "Operation-Id": upstream.operation_id,
            "X-Provider": "private-provider",
            "Set-Cookie": "private-cookie",
          },
        }),
      );
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const response = await handleControlPanel(
          request(
            path,
            path.includes("change-password")
              ? {
                  current_password: "old-password",
                  new_password: "new-password",
                }
              : undefined,
          ),
          env,
        );
        expect(await response.json()).toEqual(upstream);
        expect(log).not.toHaveBeenCalled();
        expect(response.headers.get("Request-Id")).toBe(upstream.request_id);
        expect(response.headers.get("Operation-Id")).toBe(
          upstream.operation_id,
        );
        expect(response.headers.has("Set-Cookie")).toBe(false);
        expect(response.headers.has("X-Provider")).toBe(false);
      } finally {
        log.mockRestore();
      }
    },
  );
  it.each(["create", "enable", "security"] as const)(
    "keeps lost %s mutation inspect-first with one attempt and a credential-free original cause",
    async (mode) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const { env, fetch } = environment(() => {
        throw new Error(
          "distinct mutation response lost private-project-intent old-password new-password token=private-token",
          { cause: new Error("underlying transport outcome unavailable") },
        );
      });
      try {
        const path =
          mode === "create"
            ? "/api/projects"
            : mode === "enable"
              ? `/api/projects/${project}/database/enable`
              : "/api/account/change-password";
        const data =
          mode === "create"
            ? input
            : mode === "enable"
              ? {}
              : {
                  current_password: "old-password",
                  new_password: "new-password",
                };
        const response = await handleControlPanel(request(path, data), env);
        const body = ProblemDetailsSchema.parse(await response.json());
        expect(body).toMatchObject({
          code:
            mode === "security"
              ? "auth.outcome_unknown"
              : "internal.unexpected",
          retry: "inspect_first",
        });
        expect(fetch).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledOnce();
        expect(log.mock.calls[0]?.[0]).toMatchObject({
          phase:
            mode === "create"
              ? "projects.create.transport"
              : mode === "enable"
                ? "projects.database_enable.transport"
                : "session.transport",
        });
        const graph = JSON.stringify(
          (log.mock.calls[0]?.[0] as Record<string, unknown> | undefined)
            ?.exception,
        );
        expect(graph).toContain("distinct mutation response lost");
        expect(graph).toContain("underlying transport outcome unavailable");
        expect(graph).not.toContain("private-token");
        if (mode === "create") expect(graph).not.toContain(input.name);
        if (mode === "security")
          expect(graph).not.toMatch(/old-password|new-password/);
      } finally {
        log.mockRestore();
      }
    },
  );
  it.each(["json", "oversize", "read_cleanup", "status_cleanup"] as const)(
    "retains owned %s response evidence without collecting or logging private bodies",
    async (mode) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const cancel = vi.fn(async () => {
        if (mode.includes("cleanup"))
          throw new Error(
            "distinct upstream cleanup rejected password=private-cleanup",
          );
      });
      const { env, fetch } = environment(() => {
        if (mode === "json")
          return new Response("private-profile-body-invalid-json", {
            headers: { "Content-Type": "application/json" },
          });
        if (mode === "read_cleanup")
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(new Uint8Array(2049));
              },
              cancel,
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        if (mode === "status_cleanup")
          return new Response(new ReadableStream({ cancel }), { status: 503 });
        return new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array(2049));
            },
            cancel,
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      });
      try {
        const response = await handleControlPanel(
          request(
            mode === "status_cleanup"
              ? "/api/account/change-password"
              : "/api/identity",
            mode === "status_cleanup"
              ? {
                  current_password: "old-password",
                  new_password: "new-password",
                }
              : undefined,
          ),
          env,
        );
        const body = ProblemDetailsSchema.parse(await response.json());
        expect(body.error_id).toBeTruthy();
        expect(fetch).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledOnce();
        const graph = JSON.stringify(
          (log.mock.calls[0]?.[0] as Record<string, unknown> | undefined)
            ?.exception,
        );
        expect(graph).toContain(
          mode === "json"
            ? "contains invalid JSON"
            : mode === "status_cleanup"
              ? "Upstream HTTP response could not be processed"
              : "exceeds its byte limit",
        );
        if (mode.includes("cleanup"))
          expect(graph).toContain("distinct upstream cleanup rejected");
        if (mode === "status_cleanup") expect(graph).toContain("503");
        expect(graph).not.toMatch(
          /private-profile-body-invalid-json|private-cleanup/,
        );
        if (mode !== "json") expect(cancel).toHaveBeenCalledOnce();
      } finally {
        log.mockRestore();
      }
    },
  );
  it("preserves archive correlation and backpressure through late failure and cancellation without a duplicate local defect", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let pulls = 0;
    const upstream = canonical("source.unavailable");
    const { env, fetch } = environment(
      () =>
        new Response(
          new ReadableStream<Uint8Array>(
            {
              pull(controller) {
                if (pulls++ === 0) controller.enqueue(new Uint8Array([1, 2]));
                else
                  controller.error(new Error("owned upstream transfer failed"));
              },
            },
            { highWaterMark: 0 },
          ),
          {
            headers: {
              "Content-Type": "application/octet-stream",
              "Request-Id": upstream.request_id,
              "Operation-Id": upstream.operation_id,
            },
          },
        ),
    );
    try {
      const response = await handleControlPanel(
        request(`/api/projects/${project}/source-archive`),
        env,
      );
      expect(pulls).toBe(0);
      expect(response.status).toBe(200);
      expect(response.headers.get("Request-Id")).toBe(upstream.request_id);
      expect(response.headers.get("Operation-Id")).toBe(upstream.operation_id);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Missing binary response");
      expect((await reader.read()).value?.byteLength).toBe(2);
      await expect(reader.read()).rejects.toThrow(
        "owned upstream transfer failed",
      );
      expect(log).not.toHaveBeenCalled();
      expect(fetch).toHaveBeenCalledOnce();
    } finally {
      log.mockRestore();
    }
  });
  it("keeps expected framing/auth and success quiet, and contains a failed log sink", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = environment(() =>
      Response.json({ authenticated: true, accountScope: "a".repeat(64) }),
    );
    try {
      expect(
        (await handleControlPanel(request("/api/identity"), env)).status,
      ).toBe(200);
      expect(
        (
          await handleControlPanel(
            new Request(`${dashboard}/api/projects`, { method: "POST" }),
            env,
          )
        ).status,
      ).toBe(403);
      expect(log).not.toHaveBeenCalled();
      log.mockImplementation(() => {
        throw new Error("owned log sink unavailable");
      });
      const failed = environment(() => {
        throw new Error("actual binding unavailable");
      });
      const response = await handleControlPanel(
        request("/api/identity"),
        failed.env,
      );
      expect(response.status).toBe(503);
      expect(ProblemDetailsSchema.parse(await response.json()).code).toBe(
        "auth.unavailable",
      );
      expect(failed.fetch).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalledOnce();
    } finally {
      log.mockRestore();
    }
  });
  it.each(["malformed", "oversized"] as const)(
    "bounds and diagnoses %s upstream problem data without echoing it",
    async (mode) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {}),
        cancel = vi.fn();
      const { env, fetch } = environment(() =>
        mode === "malformed"
          ? new Response("private-problem-body", {
              status: 503,
              headers: { "Content-Type": "application/problem+json" },
            })
          : new Response(
              new ReadableStream({
                start(controller) {
                  controller.enqueue(new Uint8Array(32769));
                },
                cancel,
              }),
              {
                status: 503,
                headers: { "Content-Type": "application/problem+json" },
              },
            ),
      );
      try {
        const response = await handleControlPanel(
          request("/api/projects"),
          env,
        );
        const body = ProblemDetailsSchema.parse(await response.json());
        expect(body).toMatchObject({
          code: "internal.unexpected",
          retry: "inspect_first",
        });
        expect(fetch).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledOnce();
        const graph = JSON.stringify(
          (log.mock.calls[0]?.[0] as Record<string, unknown> | undefined)
            ?.exception,
        );
        expect(graph).toContain(
          mode === "malformed"
            ? "contains invalid JSON"
            : "exceeds its byte limit",
        );
        expect(graph).not.toContain("private-problem-body");
        if (mode === "oversized") expect(cancel).toHaveBeenCalledOnce();
      } finally {
        log.mockRestore();
      }
    },
  );
  it("retains a real upstream reader failure after partial JSON without logging its bytes", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    let reads = 0;
    const original = new Error("distinct upstream profile stream reset", {
      cause: Object.assign(new Error("underlying socket closed"), {
        code: "EPIPE",
      }),
    });
    const upstream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          if (reads++ === 0)
            controller.enqueue(
              new TextEncoder().encode('{"private":"private-partial-profile"'),
            );
          else controller.error(original);
        },
      },
      { highWaterMark: 0 },
    );
    const { env } = environment(
      () =>
        new Response(upstream, {
          headers: { "Content-Type": "application/json" },
        }),
    );
    try {
      expect(
        (await handleControlPanel(request("/api/identity"), env)).status,
      ).toBe(503);
      expect(upstream.locked).toBe(false);
      expect(log).toHaveBeenCalledOnce();
      const graph = JSON.stringify(
        (log.mock.calls[0]?.[0] as Record<string, unknown> | undefined)
          ?.exception,
      );
      expect(graph).toContain("distinct upstream profile stream reset");
      expect(graph).toContain("underlying socket closed");
      expect(graph).toContain("EPIPE");
      expect(graph).not.toContain("private-partial-profile");
    } finally {
      log.mockRestore();
    }
  });
  it("bounds actual logged graph/text and ignores hostile data getters and provider payload objects", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {}),
      getter = vi.fn(() => {
        throw new Error("getter executed");
      });
    const data = Object.defineProperty(
      { body: "private-provider-body" },
      "message",
      { get: getter },
    );
    const cause = new AggregateError(
      [
        new Error(
          `distinct huge transport reason password=private-huge ${"界".repeat(32000)}`,
        ),
        data,
        ...Array.from(
          { length: 12 },
          (_, index) => new Error(`distinct bounded child ${index}`),
        ),
      ],
      "distinct aggregate transport failure",
    );
    const { env } = environment(() => {
      throw cause;
    });
    try {
      const response = await handleControlPanel(request("/api/identity"), env);
      expect(response.status).toBe(503);
      expect(log).toHaveBeenCalledOnce();
      expect(getter).not.toHaveBeenCalled();
      const record = log.mock.calls[0]?.[0] as Record<string, unknown>;
      const graph = JSON.stringify(record);
      expect(graph).toContain("distinct aggregate transport failure");
      expect(graph).toContain("distinct huge transport reason");
      expect(graph).not.toMatch(
        /private-provider-body|private-huge|getter executed/,
      );
      expect(new TextEncoder().encode(graph).byteLength).toBeLessThanOrEqual(
        32768,
      );
      expect(record.exception).toMatchObject({ incomplete: true });
    } finally {
      log.mockRestore();
    }
  });
  it.each(["create", "enable"] as const)(
    "preserves authoritative %s denial and its reference without local recapture",
    async (mode) => {
      const upstream = canonical(
        mode === "create"
          ? "project.quota_exceeded"
          : "project.entitlement_unknown",
      );
      const { env, fetch } = environment(() =>
        Response.json(upstream, {
          status: upstream.status,
          headers: {
            "Content-Type": "application/problem+json",
            "Request-Id": upstream.request_id,
            "Operation-Id": upstream.operation_id,
          },
        }),
      );
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const response = await handleControlPanel(
          request(
            mode === "create"
              ? "/api/projects"
              : `/api/projects/${project}/database/enable`,
            mode === "create" ? input : {},
          ),
          env,
        );
        expect(await response.json()).toEqual(upstream);
        expect(response.status).toBe(upstream.status);
        expect(log).not.toHaveBeenCalled();
        expect(fetch).toHaveBeenCalledOnce();
      } finally {
        log.mockRestore();
      }
    },
  );
  it("captures a real asset transport failure without contacting Platform or losing safe response headers", async () => {
    const { env, fetch } = environment(() => {
      throw new Error("unexpected Platform call");
    });
    env.ASSETS.fetch.mockRejectedValueOnce(
      new Error("distinct asset service unavailable token=private-asset"),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await handleControlPanel(request("/"), env);
      const body = ProblemDetailsSchema.parse(await response.json());
      expect(response.status).toBe(500);
      expect(fetch).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledOnce();
      expect(log.mock.calls[0]?.[0]).toMatchObject({
        phase: "assets.fetch",
        error_id: body.error_id,
      });
      const graph = JSON.stringify(log.mock.calls[0]?.[0]);
      expect(graph).toContain("distinct asset service unavailable");
      expect(graph).not.toContain("private-asset");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    } finally {
      log.mockRestore();
    }
  });
  it("joins a valid caller operation reference without treating it as mutation idempotency or logging an invalid value", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const operation of [
        crypto.randomUUID(),
        "private-invalid-operation",
      ]) {
        const { env, fetch } = environment(() => {
          throw new Error("distinct referenced binding failure");
        });
        const incoming = request("/api/projects", input);
        incoming.headers.set("Operation-Id", operation);
        const response = await handleControlPanel(incoming, env);
        const body = ProblemDetailsSchema.parse(await response.json());
        expect(fetch).toHaveBeenCalledOnce();
        expect(fetch.mock.calls[0]?.[0].headers.get("Operation-Id")).toBe(
          body.operation_id,
        );
        if (operation === "private-invalid-operation")
          expect(body.operation_id).not.toBe(operation);
        else expect(body.operation_id).toBe(operation);
      }
      expect(log).toHaveBeenCalledTimes(2);
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        "private-invalid-operation",
      );
    } finally {
      log.mockRestore();
    }
  });
});
