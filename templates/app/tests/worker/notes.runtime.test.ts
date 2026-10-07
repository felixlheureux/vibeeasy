import { applyD1Migrations } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it } from "vitest";
import { createAuth } from "../../src/server/auth";
import {
  CreateNoteResponseSchema,
  NotesResponseSchema,
} from "../../src/shared/contracts/notes";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
let cookie = "";
let userId = "";
beforeEach(async () => {
  for (const table of ["notes", "session", "account", "user", "rate_limit"])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  const created = await createAuth(env).api.createUser({
    body: { name: "A", email: "a@app.test", password: "test-password-123" },
  });
  userId = created.user.id;
  const response = await exports.default.fetch(
    new Request("https://app.test/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://app.test",
      },
      body: JSON.stringify({
        email: "a@app.test",
        password: "test-password-123",
      }),
    }),
  );
  expect(response.status).toBe(200);
  cookie = (response.headers.get("Set-Cookie") ?? "").split(";")[0];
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
