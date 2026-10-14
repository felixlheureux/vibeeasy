import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vitest";
import app from "../../src/server/index";
import { LOCAL_APP_ORIGIN } from "../../src/shared/development-app";

const live = "https://app.test";
const development = {
  ...env,
  VIBEEASY_APP_ORIGIN: LOCAL_APP_ORIGIN,
  VIBEEASY_APP_LOCAL_ORIGIN: LOCAL_APP_ORIGIN,
};
beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS));
beforeEach(async () => {
  for (const table of ["notes", "session", "account", "user", "rate_limit"])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
});
function request(
  origin: string,
  path: string,
  body?: unknown,
  cookie = "",
  extra: Record<string, string> = {},
) {
  return new Request(`${origin}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Origin: origin,
      Cookie: cookie,
      "Content-Type": "application/json",
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const credentials = {
  name: "Local",
  email: "local@app.test",
  password: "local-password-123",
};
it("uses local signup, session, protected data, logout and fresh login", async () => {
  const signup = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", credentials),
    development,
  );
  expect(signup.status).toBe(200);
  const localHeader = signup.headers.get("Set-Cookie") ?? "";
  expect(localHeader).toMatch(/^vibeeasy-app\.session_token=/);
  expect(localHeader).toContain("HttpOnly");
  expect(localHeader).toContain("SameSite=Lax");
  expect(localHeader).not.toMatch(/Secure|Domain=/i);
  const localCookie = localHeader.split(";")[0];
  const localSession = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/get-session", undefined, localCookie),
    development,
  );
  const session = (await localSession.json()) as { user: { id: string } };
  expect(session.user.id).toBeTruthy();
  expect(
    (
      await app.fetch(
        request(
          LOCAL_APP_ORIGIN,
          "/api/notes",
          { text: "Same Working data" },
          localCookie,
        ),
        development,
      )
    ).status,
  ).toBe(201);

  expect(
    (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/auth/sign-out", {}, localCookie),
        development,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/notes", undefined, localCookie),
        development,
      )
    ).status,
  ).toBe(401);
  const login = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-in/email", credentials),
    development,
  );
  expect(login.status).toBe(200);
  const cookie = (login.headers.get("Set-Cookie") ?? "").split(";")[0];
  expect(
    await (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/notes", undefined, cookie),
        development,
      )
    ).json(),
  ).toMatchObject({ notes: [{ text: "Same Working data" }] });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 1 });
});

it("rejects foreign hosts/origins, ports, forwarded values and callbacks before account writes", async () => {
  const bad = [
    request("https://foreign.test", "/api/auth/sign-up/email", credentials),
    request("http://localhost:5173", "/api/auth/sign-up/email", credentials),
    request("http://127.0.0.1:5174", "/api/auth/sign-up/email", credentials),
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", credentials, "", {
      Host: "foreign.test",
    }),
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", credentials, "", {
      Origin: live,
    }),
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", credentials, "", {
      Forwarded: "host=app.test;proto=https",
    }),
    request(
      "http://localhost:5173",
      "/api/auth/sign-up/email",
      credentials,
      "",
      { "x-forwarded-host": "foreign.test", "x-forwarded-proto": "https" },
    ),
    request(
      "http://localhost:5173",
      "/api/auth/sign-up/email",
      credentials,
      "",
      { "x-forwarded-host": "app.test", "x-forwarded-proto": "http" },
    ),
    request(
      "http://localhost:5173",
      "/api/auth/sign-up/email",
      credentials,
      "",
      {
        "x-forwarded-host": "app.test,foreign.test",
        "x-forwarded-proto": "https",
      },
    ),
  ];
  for (const input of bad) {
    const response = await app.fetch(input, development);
    expect(response.status, input.url).toBe(403);
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(await response.json()).toEqual({ error: { code: "auth_failed" } });
  }
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 0 });
});

it("keeps production HTTPS-only and loopback-ineligible; invalid development capability fails configuration", async () => {
  for (const input of [
    request(LOCAL_APP_ORIGIN, "/api/auth/get-session"),
    request("https://foreign.test", "/api/auth/get-session"),
    request(live, "/api/auth/get-session", undefined, "", {
      "x-forwarded-host": "127.0.0.1:5173",
      "x-forwarded-proto": "http",
    }),
    request(live, "/api/auth/sign-up/email", {
      ...credentials,
      callbackURL: LOCAL_APP_ORIGIN,
    }),
  ])
    expect((await app.fetch(input, env)).status).toBe(403);
  for (const bindings of [
    { ...env, VIBEEASY_APP_ORIGIN: LOCAL_APP_ORIGIN },
    { ...env, VIBEEASY_APP_ORIGIN: "https://127.0.0.2" },
    { ...env, VIBEEASY_APP_LOCAL_ORIGIN: "" },
    { ...env, VIBEEASY_APP_LOCAL_ORIGIN: "http://localhost:5173" },
  ])
    expect(
      (await app.fetch(request(live, "/api/auth/get-session"), bindings))
        .status,
    ).toBe(500);
});

it.each([
  "https://foreign.test/",
  "http://localhost:5173/",
  `${live}/`,
  "//foreign.test/",
])("rejects callback %s without an account write", async (callbackURL) => {
  const response = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", {
      ...credentials,
      callbackURL,
    }),
    development,
  );
  expect(response.status).toBe(403);
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 0 });
});

it.each([undefined, "http"])(
  "admits pinned Vite's exact local forwarded host with protocol %s",
  async (protocol) => {
    const headers: Record<string, string> = {
      Host: "127.0.0.1:5173",
      "x-forwarded-host": "127.0.0.1:5173",
    };
    if (protocol) headers["x-forwarded-proto"] = protocol;
    expect(
      (
        await app.fetch(
          request(
            LOCAL_APP_ORIGIN,
            "/api/auth/sign-up/email",
            credentials,
            "",
            headers,
          ),
          development,
        )
      ).status,
    ).toBe(200);
  },
);
it("accepts only corroborating production proxy hints without expanding its origin", async () => {
  expect(
    (
      await app.fetch(
        request(live, "/api/auth/sign-up/email", credentials, "", {
          "x-forwarded-host": "app.test",
          "x-forwarded-proto": "https",
        }),
        env,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await app.fetch(
        request(live, "/api/auth/get-session", undefined, "", {
          "x-forwarded-proto": "http",
        }),
        env,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/auth/get-session", undefined, "", {
          "x-forwarded-proto": "https",
        }),
        development,
      )
    ).status,
  ).toBe(403);
});
