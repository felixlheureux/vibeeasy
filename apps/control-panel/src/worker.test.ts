import { MAX_SIGN_IN_REQUEST_BYTES, newId } from "@vibeeasy/contracts";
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
      PREVIEW_BASE_HOST: "preview.vibeeasy.dev",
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
  it("maps list filters and cursors, rejects malformed selectors and leaves mutations unmapped", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    await handleControlPanel(
      new Request(
        `${dashboard}/api/projects?q=literal%25&cursor=opaque&include_archived=true`,
      ),
      env,
    );
    expect(fetch.mock.calls[0]?.[0].url).toBe(
      "https://api-dev.vibeeasy.dev/v1/projects?q=literal%25&cursor=opaque&include_archived=true",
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
      404,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it("maps workspace observation and explicit same-origin warm preview to Platform without accepting client headers", async () => {
  const id = newId("project");
  const { env, fetch } = environment(() => Response.json({}));
  await handleControlPanel(
    new Request(`${dashboard}/api/projects/${id}/workspace`),
    env,
  );
  expect(fetch.mock.calls[0]?.[0].url).toBe(
    `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace`,
  );
  const path = `/api/projects/${id}/workspace/preview-url`;
  expect(
    (
      await handleControlPanel(
        new Request(`${dashboard}${path}`, {
          method: "POST",
          headers: { Origin: "https://attacker.invalid" },
        }),
        env,
      )
    ).status,
  ).toBe(403);
  await handleControlPanel(post(path), env);
  expect(fetch.mock.calls[1]?.[0].method).toBe("POST");
  expect(fetch.mock.calls[1]?.[0].url).toBe(
    `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace/preview-url`,
  );
  expect(fetch.mock.calls[1]?.[0].headers.get("Idempotency-Key")).toBeNull();
  expect(
    (await handleControlPanel(new Request(`${dashboard}${path}`), env)).status,
  ).toBe(404);
  expect(fetch).toHaveBeenCalledTimes(2);
});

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
      expect(names.sort()).toEqual(["accept", "cookie"]);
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

it("permits only the dedicated preview namespace in the document framing CSP", async () => {
  const { env } = environment(() => new Response(null));
  const response = await handleControlPanel(
    new Request(`${dashboard}/projects/${newId("project")}`),
    env,
  );
  expect(response.headers.get("Content-Security-Policy")).toContain(
    "frame-src https://*.preview.vibeeasy.dev;",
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
    expect(headerNames).toEqual(["cookie"]);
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
  expect(response.status).toBe(503);
  expect(await response.json()).toMatchObject({
    code: "auth.outcome_unknown",
    retry: "inspect_first",
  });
});

describe("dashboard Project Accounts transport", () => {
  const id = newId("project");
  const path = `/api/projects/${id}/accounts/working`;
  const password = " exact password bytes ";
  const input = { email: " First@Example.com ", name: " First 人 ", password };
  function request(
    suffix = "",
    body: unknown = input,
    extra: Record<string, string> = {},
    method = suffix ? "POST" : "GET",
  ) {
    return new Request(`${dashboard}${path}${suffix}`, {
      method,
      headers: {
        Origin: dashboard,
        "Content-Type": "application/json",
        Cookie: "__Secure-better-auth.session_token=opaque; generated=private",
        ...extra,
      },
      ...(method === "POST"
        ? { body: typeof body === "string" ? body : JSON.stringify(body) }
        : {}),
    });
  }
  it("maps exact private Working/Live routes with only the checked session and safe output", async () => {
    const { env, fetch } = environment(async (upstream) => {
      const target = upstream.url.includes("/live") ? "live" : "working";
      const status = {
        target,
        capability: true,
        state: "created",
        email: "first@example.com",
      };
      const body =
        upstream.method === "GET"
          ? status
          : {
              state: upstream.url.endsWith("first-user") ? "created" : "reset",
              status,
            };
      return Response.json(body, {
        headers: {
          "Set-Cookie": cookie,
          Location: "https://evil.test",
          "X-Provider": "private",
        },
      });
    });
    for (const target of ["working", "live"]) {
      const read = new Request(
        request().url.replace("working", target),
        request(),
      );
      const status = await handleControlPanel(read, env);
      expect(await status.json()).toMatchObject({ target, state: "created" });
      expect(status.headers.get("Cache-Control")).toBe("no-store");
      for (const operation of ["first-user", "reset-password"]) {
        const req = request(
          `/${operation}`,
          operation === "first-user"
            ? input
            : { password, expected_version: 0 },
          { Authorization: "Bearer forged", "X-Actor": "forged" },
        );
        const response = await handleControlPanel(
          new Request(req.url.replace("working", target), req),
          env,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
        expect(response.headers.has("Set-Cookie")).toBe(false);
        expect(response.headers.has("Location")).toBe(false);
        expect(response.headers.has("X-Provider")).toBe(false);
        const upstream = fetch.mock.calls.at(-1)?.[0];
        expect(upstream?.url).toBe(
          `https://api-dev.vibeeasy.dev/v1/control-panel/projects/${id}/accounts/${target}/${operation}`,
        );
        expect(upstream?.redirect).toBe("manual");
        expect(upstream?.headers.get("Cookie")).toBe(
          "__Secure-better-auth.session_token=opaque",
        );
        expect(upstream?.headers.get("Origin")).toBe(dashboard);
        expect(upstream?.headers.has("Authorization")).toBe(false);
        expect(upstream?.headers.has("X-Actor")).toBe(false);
        expect(await upstream?.json()).toEqual(
          operation === "first-user"
            ? { email: "first@example.com", name: "First 人", password }
            : { password, expected_version: 0 },
        );
      }
    }
  });
  it("rejects selectors, CSRF, wrong methods, ambient credentials and invalid/oversized bodies before forwarding", async () => {
    const { env, fetch } = environment(() => Response.json({}));
    for (const req of [
      request("/first-user", input, { Origin: "https://evil.test" }),
      request("/first-user", input, { Origin: "" }),
      request("/first-user", input, { "Sec-Fetch-Site": "same-site" }),
      request("", input, { "Sec-Fetch-Site": "cross-site" }),
      request("", input, {
        Cookie: "generated=session; better-auth.session_token=insecure",
      }),
      request("", input, {
        Cookie:
          "__Secure-better-auth.session_token=a; __Secure-better-auth.session_token=b",
      }),
      request("/first-user", { ...input, userId: "other" }),
      request("/first-user", { ...input, password: "short" }),
      request("/first-user", "{"),
      request("/first-user", " ".repeat(4097)),
      request("/reset-password", { password, expected_version: -1 }),
      request("/reset-password", {
        password,
        expected_version: 0,
        role: "admin",
      }),
      request("/first-user", input, { "Content-Type": "text/plain" }),
      request("?extra=1"),
      new Request(request().url.replace(id, "prj_invalid")),
      new Request(request().url.replace("working", "evil")),
    ])
      expect(
        (await handleControlPanel(req, env)).status,
      ).toBeGreaterThanOrEqual(400);
    for (const req of [
      request("", input, {}, "POST"),
      request("/first-user", input, {}, "GET"),
      request("/other"),
    ])
      expect((await handleControlPanel(req, env)).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("supports the local host-only session token and propagates cancellation", async () => {
    const { env, fetch } = environment(() =>
      Response.json({
        target: "working",
        capability: true,
        state: "available",
      }),
    );
    env.DASHBOARD_URL = "http://localhost:5173";
    const controller = new AbortController();
    await handleControlPanel(
      new Request(`${env.DASHBOARD_URL}${path}`, {
        headers: {
          Cookie: "better-auth.session_token=local; unrelated=secret",
        },
        signal: controller.signal,
      }),
      env,
    );
    expect(fetch.mock.calls[0]?.[0].headers.get("Cookie")).toBe(
      "better-auth.session_token=local",
    );
    controller.abort();
    expect(fetch.mock.calls[0]?.[0].signal.aborted).toBe(true);
    await handleControlPanel(
      new Request(`${env.DASHBOARD_URL}${path}`, {
        headers: {
          Cookie: "__Secure-better-auth.session_token=cloud; unrelated=secret",
        },
      }),
      env,
    );
    expect(fetch.mock.calls[1]?.[0].headers.get("Cookie")).toBe(
      "__Secure-better-auth.session_token=cloud",
    );
  });
  it("preserves unknown/reset conflict results but rejects credential echoes, wrong targets, redirects and raw failures", async () => {
    for (const body of [
      { password },
      { target: "live", capability: true, state: "created" },
      { target: "working", capability: true, state: "created", password },
      {
        target: "working",
        capability: true,
        state: "created",
        email: "x".repeat(3000),
      },
    ]) {
      const { env } = environment(() => Response.json(body));
      const response = await handleControlPanel(request(), env);
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain(password);
    }
    for (const state of ["unknown", "conflict", "unavailable"]) {
      const body = {
        state,
        status: {
          target: "working",
          capability: true,
          state: "created",
          recovery: { state: "ready", version: 1 },
        },
      };
      const { env } = environment(() => Response.json(body));
      expect(
        await (
          await handleControlPanel(
            request("/reset-password", { password, expected_version: 0 }),
            env,
          )
        ).json(),
      ).toEqual(body);
    }
    for (const handler of [
      () => {
        throw new Error(password);
      },
      () =>
        new Response(password, {
          status: 302,
          headers: { Location: "https://evil.test" },
        }),
      () =>
        Response.json({
          state: "created",
          status: { target: "working", capability: true, state: "created" },
        }),
      () => new Response(password, { status: 500 }),
    ]) {
      const { env, fetch } = environment(handler);
      const response = await handleControlPanel(
        request("/reset-password", { password, expected_version: 0 }),
        env,
      );
      expect(response.status).toBe(503);
      expect(await response.json()).toMatchObject({
        retry: "inspect_first",
        code: "auth.outcome_unknown",
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    }
    for (const status of [400, 401, 403, 404, 409]) {
      const { env } = environment(() => new Response(password, { status }));
      const response = await handleControlPanel(request("/first-user"), env);
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain(password);
    }
  });
});
