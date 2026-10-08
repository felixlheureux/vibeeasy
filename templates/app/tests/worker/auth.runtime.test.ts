import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import app from "../../src/server/index";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
beforeEach(async () => {
  for (const table of ["notes", "session", "account", "user", "rate_limit"])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
});
const request = (
  path: string,
  body?: unknown,
  cookie = "",
  origin = "https://app.test",
) =>
  exports.default.fetch(
    new Request(`https://app.test${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Cookie: cookie,
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
async function account(email: string) {
  const response = await request("/api/auth/sign-up/email", {
    email,
    name: email,
    password: "test-password-123",
    role: "admin",
    bootstrapClaim: "untrusted",
    emailVerified: true,
  });
  const created = (await response.clone().json()) as { user: { id: string } };
  expect(response.status).toBe(200);
  const setCookie = response.headers.get("Set-Cookie") ?? "";
  expect(setCookie).toMatch(/^__Secure-vibeeasy-app\.session_token=/);
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("Secure");
  expect(setCookie).not.toMatch(/Domain=/i);
  expect(created.user).not.toHaveProperty("role");
  expect(created.user).not.toHaveProperty("bootstrapClaim");
  expect(created.user).toHaveProperty("emailVerified", false);
  return { id: created.user.id, cookie: setCookie.split(";")[0] };
}
it("closes retired internal/admin surfaces and protects unauthenticated Notes", async () => {
  for (const path of [
    "/api/internal/accounts",
    "/api/internal/accounts/create",
    "/api/internal/accounts/first-user",
    "/api/internal/accounts/status",
    "/api/internal/accounts/reset",
    "/api/auth/admin/create-user",
    "/api/auth/admin/set-user-password",
    "/api/auth/first-user-recovery",
  ]) {
    const response = await request(path, {
      email: "x@app.test",
      password: "private-password",
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("Set-Cookie")).toBeNull();
  }
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 0 });
  for (const body of [undefined, { text: "private" }]) {
    const response = await request("/api/notes", body);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthenticated" },
    });
  }
});
it("isolates two users, assigns ownership on the server and revokes logged-out sessions", async () => {
  const a = await account("a@app.test");
  const b = await account("b@app.test");
  expect(
    (await request("/api/notes", { text: "A private note" }, a.cookie)).status,
  ).toBe(201);
  expect(
    await (await request("/api/notes", undefined, b.cookie)).json(),
  ).toEqual({ notes: [] });
  expect(
    (await request("/api/notes", { text: "attack", user_id: a.id }, b.cookie))
      .status,
  ).toBe(400);
  expect(
    (await request("/api/notes", { text: "B private note" }, b.cookie)).status,
  ).toBe(201);
  const own = await request("/api/notes", undefined, b.cookie);
  expect(await own.json()).toMatchObject({
    notes: [{ text: "B private note" }],
  });
  expect(
    await env.DB.prepare("SELECT user_id FROM notes WHERE text = ?")
      .bind("B private note")
      .first(),
  ).toEqual({ user_id: b.id });
  const login = await request("/api/auth/sign-in/email", {
    email: "a@app.test",
    password: "test-password-123",
  });
  expect(login.status).toBe(200);
  const session = await request("/api/auth/get-session", undefined, a.cookie);
  expect(await session.json()).toMatchObject({ user: { id: a.id } });
  expect((await request("/api/auth/sign-out", {}, a.cookie)).status).toBe(200);
  expect(
    await (await request("/api/auth/get-session", undefined, a.cookie)).json(),
  ).toBeNull();
  expect((await request("/api/notes", undefined, a.cookie)).status).toBe(401);
  expect((await request("/api/notes", undefined, b.cookie)).status).toBe(200);
});
it("enforces database-backed rate limiting with fixed errors and no credential details", async () => {
  for (let i = 0; i < 3; i++) {
    const response = await request("/api/auth/sign-in/email", {
      email: "unknown@app.test",
      password: "private-password",
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: "auth_failed" } });
  }
  const blocked = await request("/api/auth/sign-in/email", {
    email: "unknown@app.test",
    password: "private-password",
  });
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("Retry-After")).toBeTruthy();
  expect(await blocked.json()).toEqual({ error: { code: "rate_limited" } });
  expect(await env.DB.prepare("SELECT count FROM rate_limit").first()).toEqual({
    count: 3,
  });
});
it("rejects foreign origins and sanitizes database errors", async () => {
  expect(
    (
      await request(
        "/api/auth/sign-in/email",
        { email: "x@app.test", password: "private-password" },
        "",
        "https://foreign.test",
      )
    ).status,
  ).toBe(403);
  await env.DB.prepare(
    "ALTER TABLE account RENAME TO unavailable_account",
  ).run();
  try {
    const response = await request("/api/auth/sign-in/email", {
      email: "x@app.test",
      password: "private-password",
    });
    // Query a present user to force the adapter to read credentials.
    const a = await env.DB.prepare(
      "INSERT INTO user (id,name,email,email_verified,created_at,updated_at) VALUES ('a','A','a@app.test',0,0,0)",
    ).run();
    expect(a.success).toBe(true);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnLog = vi.spyOn(console, "warn").mockImplementation(() => {});
    const failed = await app.fetch(
      new Request("https://app.test/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          Origin: "https://app.test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: "a@app.test",
          password: "private-password",
        }),
      }),
      env,
    );
    expect(errorLog).not.toHaveBeenCalled();
    expect(warnLog).not.toHaveBeenCalled();
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: { code: "server_error" } });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "server_error" } });
  } finally {
    await env.DB.prepare(
      "ALTER TABLE unavailable_account RENAME TO account",
    ).run();
  }
});

it("fails closed when exact runtime auth inputs are absent", async () => {
  for (const bindings of [
    { ...env, VIBEEASY_APP_ORIGIN: "" },
    { ...env, VIBEEASY_APP_ORIGIN: "https://app.test/path" },
    { ...env, BETTER_AUTH_SECRET: "" },
  ]) {
    const response = await app.fetch(
      new Request("https://untrusted.test/api/auth/get-session"),
      bindings,
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: { code: "server_error" } });
  }
});

it.each([
  null,
  { name: "A", email: "invalid", password: "password123" },
  { name: "A", email: "a@app.test", password: "short" },
  { name: "A", email: "a@app.test", password: "x".repeat(129) },
])(
  "rejects invalid signup input %# without creating an account",
  async (body) => {
    const response = await request("/api/auth/sign-up/email", body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "auth_failed" } });
    expect(
      await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
    ).toEqual({ count: 0 });
    expect(
      await env.DB.prepare("SELECT count(*) AS count FROM account").first(),
    ).toEqual({ count: 0 });
  },
);
it("rejects malformed and oversized signup bodies without writing credentials", async () => {
  const malformed = await exports.default.fetch(
    new Request("https://app.test/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        Origin: "https://app.test",
        "Content-Type": "application/json",
      },
      body: "{",
    }),
  );
  expect(malformed.status).toBe(400);
  const oversized = await request("/api/auth/sign-up/email", {
    padding: "x".repeat(4096),
  });
  expect(oversized.status).toBe(413);
  expect(await oversized.json()).toEqual({ error: { code: "invalid_input" } });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 0 });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM account").first(),
  ).toEqual({ count: 0 });
});

it("keeps same-email uniqueness and exact password bytes with library-owned hashing", async () => {
  const password = "  exact-password-123  ";
  const signup = await request("/api/auth/sign-up/email", {
    name: "Ordinary",
    email: "ordinary@app.test",
    password,
  });
  expect(signup.status).toBe(200);
  const stored = await env.DB.prepare("SELECT password FROM account").first<{
    password: string;
  }>();
  expect(stored?.password).toBeTruthy();
  expect(stored?.password).not.toBe(password);
  const duplicate = await request("/api/auth/sign-up/email", {
    name: "Duplicate",
    email: "ordinary@app.test",
    password: "different-password",
  });
  expect(duplicate.status).toBe(422);
  expect(await duplicate.json()).toEqual({ error: { code: "auth_failed" } });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM user").first(),
  ).toEqual({ count: 1 });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM account").first(),
  ).toEqual({ count: 1 });
  expect(
    (
      await request("/api/auth/sign-in/email", {
        email: "ordinary@app.test",
        password: password.trim(),
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await request("/api/auth/sign-in/email", {
        email: "ordinary@app.test",
        password,
      })
    ).status,
  ).toBe(200);
});
