import {
  DashboardHandoffStartSchema,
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
      PLATFORM_URL: "https://api-dev.vibeeasy.dev",
      BETTER_AUTH_URL: "https://auth-dev.vibeeasy.dev",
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
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "email=person%40example.com&password=secret",
  });
}

describe("dashboard session boundary", () => {
  it("rejects preview-origin posts before contacting Platform", async () => {
    const { env, fetch } = environment(
      () => new Response(null, { status: 200 }),
    );
    expect(
      (
        await handleControlPanel(
          post("/api/sign-in", "https://p-example.vibeeasy.dev"),
          env,
        )
      ).status,
    ).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sets only host-scoped HttpOnly cookies and does not return sign-in tokens", async () => {
    const { env, fetch } = environment(
      () =>
        new Response(JSON.stringify({ token: "secret" }), {
          headers: { "Set-Cookie": cookie },
        }),
    );
    const result = await handleControlPanel(post("/api/sign-in"), env);
    expect(result.status).toBe(303);
    expect(result.headers.get("Set-Cookie")).toBe(cookie);
    expect(await result.text()).toBe("");
    const forwarded = fetch.mock.calls[0]?.[0];
    expect(forwarded?.url).toBe("https://api-dev.vibeeasy.dev/session/sign-in");
    expect(await forwarded?.json()).toEqual({
      email: "person@example.com",
      password: "secret",
    });
  });

  it("does not forward invalid or malformed sign-in forms", async () => {
    const { env, fetch } = environment(() => new Response(null));
    for (const body of [
      "email=bad&password=secret",
      "email=person%40example.com&password=",
      "email=person%40example.com",
      `email=person%40example.com&password=secret&padding=${"x".repeat(MAX_SIGN_IN_REQUEST_BYTES)}`,
    ]) {
      const request = new Request(`${dashboard}/api/sign-in`, {
        method: "POST",
        headers: {
          Origin: dashboard,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
      });
      expect((await handleControlPanel(request, env)).status).toBe(303);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects broad or browser-readable cookies", async () => {
    for (const badCookie of [
      `${cookie}; Domain=.vibeeasy.dev`,
      "better-auth.session_token=opaque; Path=/; Secure",
      "better-auth.session_token=opaque; Path=/; HttpOnly",
    ]) {
      const { env } = environment(
        () => new Response(null, { headers: { "Set-Cookie": badCookie } }),
      );
      expect((await handleControlPanel(post("/api/sign-in"), env)).status).toBe(
        503,
      );
    }
  });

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

describe("dashboard handoff transport", () => {
  const intent = "a".repeat(64);
  const receipt = "b".repeat(64);
  const proof = "c".repeat(64);
  it("fails unsafe destinations to root and navigates only to configured Auth", async () => {
    const { env, fetch } = environment(() =>
      Response.json({
        intent,
        url: `https://auth-dev.vibeeasy.dev/dashboard/sign-in?intent=${intent}`,
      }),
    );
    const response = await handleControlPanel(
      new Request(`${dashboard}/api/auth/start`, {
        method: "POST",
        headers: {
          Origin: dashboard,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ returnPath: "//evil.invalid" }),
      }),
      env,
    );
    expect(response.status).toBe(200);
    const forwarded = fetch.mock.calls[0]?.[0];
    if (!forwarded) throw new Error("Missing owned facade request");
    expect(
      DashboardHandoffStartSchema.parse(await forwarded.json()).returnPath,
    ).toBe("/");
    expect(response.headers.get("Set-Cookie")).toMatch(
      /__Host-ve_dashboard_handoff=.*; Path=\/; HttpOnly; SameSite=Lax; Max-Age=180; Secure/,
    );
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    const body = await response.text();
    expect(body).toContain("https://auth-dev.vibeeasy.dev/dashboard/sign-in");
    expect(body).not.toContain("browserProof");
    env.PLATFORM.fetch = vi.fn(async () =>
      Response.json({
        intent,
        url: `https://evil.invalid/dashboard/sign-in?intent=${intent}`,
      }),
    );
    const denied = await handleControlPanel(post("/api/auth/start"), env);
    expect(denied.status).toBe(503);
    expect(denied.headers.has("Set-Cookie")).toBe(false);
  });
  it("requires the initiating HttpOnly proof and discards credentials/cookies on upstream failure", async () => {
    const { env, fetch } = environment(
      () =>
        new Response("secret", {
          status: 401,
          headers: { "Set-Cookie": cookie },
        }),
    );
    const url = `${dashboard}/api/auth/finish?intent=${intent}&receipt=${receipt}`;
    expect((await handleControlPanel(new Request(url), env)).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    const response = await handleControlPanel(
      new Request(url, {
        headers: { Cookie: `__Host-ve_dashboard_handoff=${intent}.${proof}` },
      }),
      env,
    );
    expect(response.status).toBe(401);
    expect(response.headers.has("Set-Cookie")).toBe(false);
    expect(await response.text()).not.toContain("secret");
    env.PLATFORM.fetch = vi.fn(async () =>
      Response.json(
        { returnPath: "/getting-started" },
        { headers: { "Set-Cookie": cookie } },
      ),
    );
    const completed = await handleControlPanel(
      new Request(url, {
        headers: { Cookie: `__Host-ve_dashboard_handoff=${intent}.${proof}` },
      }),
      env,
    );
    expect(completed.status).toBe(303);
    expect(completed.headers.get("Location")).toBe("/getting-started");
    expect(completed.headers.getSetCookie()).toHaveLength(2);
    expect(await completed.text()).toBe("");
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

it("maps workspace observation and explicit same-origin ensure to Platform without accepting client headers", async () => {
  const id = newId("project");
  const { env, fetch } = environment(() => Response.json({}));
  await handleControlPanel(
    new Request(`${dashboard}/api/projects/${id}/workspace`),
    env,
  );
  expect(fetch.mock.calls[0]?.[0].url).toBe(
    `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace`,
  );
  const path = `/api/projects/${id}/workspace/ensure`;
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
    `https://api-dev.vibeeasy.dev/v1/projects/${id}/workspace/ensure`,
  );
  expect(fetch.mock.calls[1]?.[0].headers.get("Idempotency-Key")).toBeTruthy();
  expect(
    (await handleControlPanel(new Request(`${dashboard}${path}`), env)).status,
  ).toBe(404);
  expect(fetch).toHaveBeenCalledTimes(2);
});
