import {
  MAX_PROJECT_CREATION_REQUEST_BYTES,
  MAX_SIGN_IN_REQUEST_BYTES,
  newId,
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
  it("maps list filters and cursors, rejects malformed selectors and unauthorized creation", async () => {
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
      401,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

it.each(["preview-url", "preview-start"])(
  "maps workspace observation and human %s to Platform without accepting client headers",
  async (operation) => {
    const id = newId("project");
    const { env, fetch } = environment(() => Response.json({}));
    await handleControlPanel(
      new Request(`${dashboard}/api/projects/${id}/workspace`),
      env,
    );
    expect(fetch.mock.calls[0]?.[0].url).toBe(
      `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace`,
    );
    const previewPost = (path: string) =>
      new Request(`${dashboard}${path}`, {
        method: "POST",
        headers: { Origin: dashboard },
      });
    const path = `/api/projects/${id}/workspace/${operation}`;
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
    const crossSite = previewPost(path);
    crossSite.headers.set("Cookie", "better-auth.session_token=valid");
    crossSite.headers.set("Sec-Fetch-Site", "cross-site");
    expect((await handleControlPanel(crossSite, env)).status).toBe(403);
    expect((await handleControlPanel(previewPost(path), env)).status).toBe(401);
    const authorized =
      operation === "preview-start"
        ? new Request(`${dashboard}${path}`, {
            method: "POST",
            headers: { Origin: dashboard, "Content-Type": "application/json" },
            body: JSON.stringify({ project_id: id }),
          })
        : previewPost(path);
    authorized.headers.set("Cookie", "better-auth.session_token=valid");
    authorized.headers.set("Authorization", "Bearer untrusted");
    authorized.headers.set("Idempotency-Key", "untrusted");
    const result = await handleControlPanel(authorized, env);
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(fetch.mock.calls[1]?.[0].headers.get("Cookie")).toBe(
      "better-auth.session_token=valid",
    );
    expect(fetch.mock.calls[1]?.[0].headers.get("Authorization")).toBeNull();
    expect(fetch.mock.calls[1]?.[0].headers.get("Origin")).toBe(
      "https://api-dev.vibeeasy.dev",
    );
    expect(fetch.mock.calls[1]?.[0].headers.get("Sec-Fetch-Site")).toBe(
      "same-origin",
    );
    expect(fetch.mock.calls[1]?.[0].method).toBe("POST");
    expect(fetch.mock.calls[1]?.[0].url).toBe(
      `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace/${operation}`,
    );
    expect(fetch.mock.calls[1]?.[0].headers.get("Idempotency-Key")).toBeNull();
    expect(
      (await handleControlPanel(new Request(`${dashboard}${path}`), env))
        .status,
    ).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(2);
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
      expect(headerNames.sort()).toEqual(["accept", "cookie"]);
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
    expect(result.status).toBe(503);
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
      expect(names.sort()).toEqual(["accept", "cookie"]);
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

it("does not replay uncertain BFF startup and refuses runtime override framing", async () => {
  const id = newId("project");
  const { env, fetch } = environment(() => {
    throw new Error("lost private response");
  });
  const path = `/api/projects/${id}/workspace/preview-start`;
  const startup = new Request(`${dashboard}${path}`, {
    method: "POST",
    headers: { Origin: dashboard },
  });
  startup.headers.set("Cookie", "better-auth.session_token=valid");
  const response = await handleControlPanel(startup, env);
  expect(response.status).toBe(504);
  expect(await response.json()).toMatchObject({
    code: "workspace.outcome_unknown",
    retry: "inspect_first",
  });
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(fetch).toHaveBeenCalledOnce();
  for (const request of [
    new Request(`${dashboard}${path}?wake=true`, {
      method: "POST",
      headers: startup.headers,
    }),
    new Request(`${dashboard}${path}`, {
      method: "POST",
      headers: startup.headers,
      body: '{"wake":true}',
    }),
  ]) {
    expect((await handleControlPanel(request, env)).status).toBe(400);
  }
  expect(fetch).toHaveBeenCalledOnce();
});
