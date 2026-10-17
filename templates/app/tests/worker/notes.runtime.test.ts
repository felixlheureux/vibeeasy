import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/d1";
import { beforeAll, beforeEach, expect, it } from "vitest";
import * as schema from "../../src/server/db/schema";
import {
  CreateNoteResponseSchema,
  NotesResponseSchema,
} from "../../src/shared/contracts/notes";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
let cookie = "";
let userId = "";
let token = "";

async function notesSession(email: string) {
  // This privileged plugin exists only in the test file. Production requests
  // still resolve the stored session through createAuth/getSession.
  const auth = betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.VIBEEASY_APP_ORIGIN,
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      provider: "sqlite",
      schema,
    }),
    advanced: {
      cookiePrefix: "vibeeasy-app",
      database: { joins: true },
    },
    plugins: [testUtils()],
    telemetry: { enabled: false },
  });
  const test = (await auth.$context).test;
  const user = await test.saveUser(test.createUser({ email, name: email }));
  const login = await test.login({ userId: user.id });
  const cookie = login.headers.get("cookie");
  if (!cookie) throw new Error("Notes test session has no cookie");
  return { userId: user.id, cookie, token: login.token };
}

beforeEach(async () => {
  await env.DB.batch(
    ["notes", "session", "account", "user", "rate_limit"].map((table) =>
      env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  ({ userId, cookie, token } = await notesSession("a@app.test"));
});
const request = (path = "/api/notes", init?: RequestInit) =>
  exports.default.fetch(
    new Request(`https://app.test${path}`, {
      ...init,
      headers: { Cookie: cookie, ...init?.headers },
    }),
  );
const post = (body: string, headers = { "Content-Type": "application/json" }) =>
  request("/api/notes", { method: "POST", headers, body });

it("creates normalized notes with real D1 and lists authoritative newest-first state", async () => {
  expect(await (await request()).json()).toEqual({ notes: [] });
  const text = "  O'Brien'); DROP TABLE notes; -- 🌱  ";
  const created = await post(JSON.stringify({ text }));
  expect(created.status).toBe(201);
  const body = CreateNoteResponseSchema.parse(await created.json());
  expect(body.note.text).toBe(text.trim());
  expect(
    await env.DB.prepare("SELECT text FROM notes WHERE id = ?")
      .bind(body.note.id)
      .first(),
  ).toEqual({ text: text.trim() });
  const second = await post(JSON.stringify({ text: "next" }));
  const newer = CreateNoteResponseSchema.parse(await second.json());
  const listed = await request();
  expect(listed.headers.get("Cache-Control")).toBe("no-store");
  expect(await listed.json()).toEqual({ notes: [newer.note, body.note] });
  const health = await request("/health");
  expect(health.status).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });
});

it("independently rejects invalid, malformed, oversized and non-JSON input without a write", async () => {
  for (const body of [
    "{",
    "null",
    JSON.stringify({ text: "   " }),
    JSON.stringify({ text: "x".repeat(501) }),
    JSON.stringify({ text: "ok", id: 1 }),
  ]) {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_input" } });
  }
  expect((await post("x".repeat(4097))).status).toBe(413);
  expect((await post("text", { "Content-Type": "text/plain" })).status).toBe(
    415,
  );
  expect(await (await request()).json()).toEqual({ notes: [] });
  expect(
    await env.DB.prepare("SELECT count(*) AS count FROM notes").first(),
  ).toEqual({ count: 0 });
});

it("bounds the database read at the newest 100 notes", async () => {
  await env.DB.batch(
    Array.from({ length: 105 }, (_, index) =>
      env.DB.prepare("INSERT INTO notes (text, user_id) VALUES (?, ?)").bind(
        `note ${index}`,
        userId,
      ),
    ),
  );
  const body = NotesResponseSchema.parse(await (await request()).json());
  expect(body.notes).toHaveLength(100);
  expect(body.notes[0].text).toBe("note 104");
  expect(body.notes.at(-1)?.text).toBe("note 5");
});

it("returns only a safe error when the real D1 query fails", async () => {
  await env.DB.prepare("ALTER TABLE notes RENAME TO unavailable_notes").run();
  try {
    for (const response of [
      await request(),
      await post(JSON.stringify({ text: "secret" })),
    ]) {
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: { code: "server_error" },
      });
    }
  } finally {
    await env.DB.prepare("ALTER TABLE unavailable_notes RENAME TO notes").run();
  }
  const missing = await request("/api/missing");
  expect(missing.status).toBe(404);
  expect(await missing.json()).toEqual({ error: { code: "not_found" } });
});

it("rejects an expired session and confines another valid user to their notes", async () => {
  expect((await post(JSON.stringify({ text: "private" }))).status).toBe(201);
  const other = await notesSession("b@app.test");
  const foreignRead = await request("/api/notes", {
    headers: { Cookie: other.cookie },
  });
  expect(foreignRead.status).toBe(200);
  expect(await foreignRead.json()).toEqual({ notes: [] });
  const foreignWrite = await request("/api/notes", {
    method: "POST",
    headers: { Cookie: other.cookie, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "other" }),
  });
  expect(foreignWrite.status).toBe(201);
  expect(
    await env.DB.prepare("SELECT user_id FROM notes WHERE text = ?")
      .bind("other")
      .first(),
  ).toEqual({ user_id: other.userId });
  await env.DB.prepare("UPDATE session SET expires_at = 0 WHERE token = ?")
    .bind(token)
    .run();
  for (const response of [
    await request(),
    await post(JSON.stringify({ text: "denied" })),
  ]) {
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "unauthenticated" },
    });
  }
  expect(
    await env.DB.prepare(
      "SELECT count(*) AS count FROM notes WHERE user_id = ?",
    )
      .bind(userId)
      .first(),
  ).toEqual({ count: 1 });
});
