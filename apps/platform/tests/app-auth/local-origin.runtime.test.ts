import { applyD1Migrations } from "cloudflare:test";
import { env as bindings } from "cloudflare:workers";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import { beforeAll, beforeEach, expect, it } from "vitest";
import type { AppBindings } from "../../../../templates/app/src/server/env.js";
import app from "../../../../templates/app/src/server/index.js";

const env = bindings as unknown as AppBindings & {
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};

const foreignOrigin = "https://app.test";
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
it("uses the managed fixed local canonical origin for signup, protected data, logout and login", async () => {
  const local = { ...development, VIBEEASY_APP_ORIGIN: LOCAL_APP_ORIGIN };
  const signup = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", credentials),
    local,
  );
  expect(signup.status).toBe(200);
  const header = signup.headers.get("Set-Cookie") ?? "";
  expect(header).toMatch(/^vibeeasy-app\.session_token=/);
  expect(header).toContain("HttpOnly");
  expect(header).toContain("SameSite=Lax");
  expect(header).not.toMatch(/Secure|Domain=/i);
  const cookie = header.split(";")[0];
  expect(
    (
      await app.fetch(
        request(
          LOCAL_APP_ORIGIN,
          "/api/notes",
          { text: "Local canonical data" },
          cookie,
        ),
        local,
      )
    ).status,
  ).toBe(201);
  expect(
    (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/auth/sign-out", {}, cookie),
        local,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/notes", undefined, cookie),
        local,
      )
    ).status,
  ).toBe(401);
  const login = await app.fetch(
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-in/email", credentials),
    local,
  );
  expect(login.status).toBe(200);
  const signedInCookie = (login.headers.get("Set-Cookie") ?? "").split(";")[0];
  const session = await app.fetch(
    request(
      LOCAL_APP_ORIGIN,
      "/api/auth/get-session",
      undefined,
      signedInCookie,
    ),
    local,
  );
  expect(await session.json()).toMatchObject({
    user: { email: credentials.email },
  });
  expect(
    await (
      await app.fetch(
        request(LOCAL_APP_ORIGIN, "/api/notes", undefined, signedInCookie),
        local,
      )
    ).json(),
  ).toMatchObject({ notes: [{ text: "Local canonical data" }] });
});

it.each([
  request("http://localhost:5173", "/api/auth/sign-up/email", credentials),
  request("http://127.0.0.1:5174", "/api/auth/sign-up/email", credentials),
  ...Array.of<Record<string, string>>(
    { Origin: foreignOrigin },
    { Host: "foreign.test" },
    { Forwarded: "host=foreign.test;proto=https" },
    { "x-forwarded-host": "foreign.test" },
    { "x-forwarded-proto": "https" },
    { "x-forwarded-host": "127.0.0.1:5173,foreign.test" },
  ).map((extra) =>
    request(
      LOCAL_APP_ORIGIN,
      "/api/auth/sign-up/email",
      credentials,
      "",
      extra,
    ),
  ),
  ...[
    foreignOrigin,
    "http://localhost:5173",
    "https://foreign.test",
    "//foreign.test",
  ].map((callbackURL) =>
    request(LOCAL_APP_ORIGIN, "/api/auth/sign-up/email", {
      ...credentials,
      callbackURL,
    }),
  ),
])(
  "rejects forged local canonical request %s before account writes",
  async (input) => {
    const local = { ...development, VIBEEASY_APP_ORIGIN: LOCAL_APP_ORIGIN };
    const response = await app.fetch(input, local);
    expect(response.status, input.url).toBe(403);
    expect(response.headers.get("Set-Cookie")).toBeNull();
    expect(
      await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
    ).toEqual({ count: 0 });
  },
);
