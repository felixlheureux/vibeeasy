import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { inspectFirstUser } from "../../src/server/accounts/first-user";
import {
  base64url,
  type Envelope,
  INTERNAL_ACCOUNTS_PATH,
} from "../../src/server/accounts/protocol";
import { createAuth } from "../../src/server/auth";
import app from "../../src/server/index";

const project_id = "prj_01JM000000E008000000000001";
let keys: CryptoKeyPair;
let projection: string;
const input = {
  email: " First@Example.COM ",
  name: " First 人 ",
  password: "  exact-password-123  ",
};
beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  keys = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  projection = JSON.stringify({
    version: 1,
    project_id,
    target: "working",
    origin: "https://app.test",
    public_key: base64url(
      new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey)),
    ),
  });
});
beforeEach(async () => {
  for (const table of [
    "notes",
    "session",
    "account",
    "user",
    "first_user_claim",
    "internal_account_nonce",
    "rate_limit",
  ])
    await env.DB.prepare(`DELETE FROM ${table}`).run();
});
async function signed(
  operation: "create" | "status" = "create",
  body: unknown = input,
  overrides: Partial<Envelope> = {},
) {
  const now = Date.now();
  const payload = {
    version: 1 as const,
    project_id,
    target: "working" as const,
    origin: "https://app.test",
    operation,
    issued_at: now,
    expires_at: now + 60_000,
    nonce: crypto.randomUUID(),
    body,
    ...overrides,
  };
  // Independent signer projection, so changing the verifier bytes breaks proof.
  const encoder = new TextEncoder();
  const rawBody = body as typeof input;
  const canonicalBody =
    operation === "create"
      ? [rawBody.email, rawBody.name, rawBody.password]
      : [];
  const digest = base64url(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(JSON.stringify(canonicalBody)),
      ),
    ),
  );
  const bytes = encoder.encode(
    JSON.stringify([
      "vibeeasy-internal-accounts-v1",
      payload.project_id,
      payload.target,
      payload.origin,
      "POST",
      INTERNAL_ACCOUNTS_PATH,
      payload.operation,
      payload.issued_at,
      payload.expires_at,
      payload.nonce,
      digest,
    ]),
  );
  return {
    ...payload,
    signature: base64url(
      new Uint8Array(
        await crypto.subtle.sign("Ed25519", keys.privateKey, bytes),
      ),
    ),
  };
}
function send(
  body: unknown,
  options: { url?: string; config?: string; method?: string } = {},
) {
  return app.fetch(
    new Request(options.url ?? `https://app.test${INTERNAL_ACCOUNTS_PATH}`, {
      method: options.method ?? "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { ...env, VIBEEASY_INTERNAL_ACCOUNTS: options.config ?? projection },
  );
}
async function status() {
  return (await send(await signed("status", {}))).json();
}
async function counts() {
  return env.DB.prepare(
    "SELECT (SELECT count(*) FROM user) AS users, (SELECT count(*) FROM account) AS accounts, (SELECT count(*) FROM session) AS sessions",
  ).first();
}
it("creates/hashes exactly one first user, preserves password bytes and recovers a lost acknowledgement with fresh status", async () => {
  expect(await status()).toEqual({ state: "available" });
  const envelope = await signed();
  const response = await send(envelope);
  expect(response.status).toBe(200);
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const result = await response.json();
  expect(result).toMatchObject({
    state: "created",
    user: { email: "first@example.com" },
  });
  expect(JSON.stringify(result)).not.toContain(input.password);
  expect(await status()).toEqual(result);
  expect((await send(envelope)).status).toBe(409);
  expect(await counts()).toEqual({ users: 1, accounts: 1, sessions: 0 });
  const row = await env.DB.prepare("SELECT password FROM account").first<{
    password: string;
  }>();
  expect(row?.password).not.toBe(input.password);
  const context = await createAuth(env).$context;
  expect(
    await context.password.verify({
      hash: row?.password ?? "",
      password: input.password,
    }),
  ).toBe(true);
  expect(
    await context.password.verify({
      hash: row?.password ?? "",
      password: input.password.trim(),
    }),
  ).toBe(false);
  const login = await createAuth(env).api.signInEmail({
    body: { email: "first@example.com", password: input.password },
  });
  expect(login.user.email).toBe("first@example.com");
  expect(login.user).not.toHaveProperty("bootstrapClaim");
  expect(
    (
      await send(
        await signed("create", { ...input, email: "other@example.com" }),
      )
    ).status,
  ).toBe(200);
  expect(await status()).toEqual(result);
});
it.each([false, true])(
  "serializes actual concurrent D1 first-user submissions (same identity=%s)",
  async (same) => {
    const envelopes = await Promise.all([
      signed(),
      signed("create", same ? input : { ...input, email: "other@example.com" }),
    ]);
    const responses = await Promise.all(envelopes.map((e) => send(e)));
    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(await counts()).toEqual({ users: 1, accounts: 1, sessions: 0 });
    expect(await status()).toMatchObject({ state: "created" });
  },
);
it("recovers an expired empty claim and fences a delayed previous Better Auth creator at its real FK insert", async () => {
  const stale = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO first_user_claim VALUES (1, ?, 'stale@example.com', 'Stale', 0, 0)",
  )
    .bind(stale)
    .run();
  expect(await status()).toEqual({ state: "available" });
  expect(await (await send(await signed())).json()).toMatchObject({
    state: "created",
  });
  await expect(
    createAuth(env, stale).api.createUser({
      body: {
        email: "stale@example.com",
        name: "Stale",
        password: input.password,
      },
    }),
  ).rejects.toThrow();
  expect(await counts()).toEqual({ users: 1, accounts: 1, sessions: 0 });
});
it("cannot release a partial Better Auth insertion even after claim expiry; partial credentials stay unknown", async () => {
  const token = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO first_user_claim VALUES (1, ?, 'partial@example.com', 'Partial', 0, 0)",
  )
    .bind(token)
    .run();
  await createAuth(env, token).api.createUser({
    body: { email: "partial@example.com", name: "Partial", role: "user" },
  });
  expect(await status()).toEqual({ state: "unknown" });
  expect(await (await send(await signed())).json()).toEqual({
    state: "unknown",
  });
  await expect(
    env.DB.prepare("DELETE FROM first_user_claim").run(),
  ).rejects.toThrow();
  expect(await counts()).toEqual({ users: 1, accounts: 0, sessions: 0 });
});
it("rejects existing users and fails closed on an inconsistent marker", async () => {
  await createAuth(env).api.createUser({
    body: {
      email: "existing@example.com",
      name: "Existing",
      password: input.password,
    },
  });
  expect(await status()).toEqual({ state: "unavailable" });
  expect(await (await send(await signed())).json()).toEqual({
    state: "unavailable",
  });
  await env.DB.prepare("DELETE FROM account").run();
  await env.DB.prepare("DELETE FROM user").run();
  await send(await signed());
  await env.DB.prepare(
    "UPDATE first_user_claim SET email = 'different@example.com'",
  ).run();
  expect(await status()).toEqual({ state: "unknown" });
});
it("rejects forged, expired, future, cross-Project/target/origin, malformed and privileged submissions without mutation", async () => {
  const now = Date.now();
  const invalid = [
    await signed("create", input, {
      expires_at: now - 1,
      issued_at: now - 60_000,
    }),
    await signed("create", input, {
      issued_at: now + 60_000,
      expires_at: now + 120_000,
    }),
    await signed("create", input, { expires_at: now + 120_000 }),
    await signed("create", input, {
      project_id: "prj_01JM000000E008000000000002",
    }),
    await signed("create", input, { target: "live" }),
    await signed("create", input, { origin: "https://other.test" }),
    await signed("create", { ...input, role: "admin" }),
    await signed("create", { ...input, password: "short" }),
    await signed("status", { email: input.email }),
    { ...(await signed()), body: { ...input, email: "forged@example.com" } },
    { ...(await signed()), signature: "A".repeat(86) },
    { ...(await signed()), version: 2 },
    {},
  ];
  for (const body of invalid) expect((await send(body)).status).toBe(401);
  expect((await send(await signed(), { config: "" })).status).toBe(401);
  expect(
    (
      await send(await signed(), {
        url: `https://other.test${INTERNAL_ACCOUNTS_PATH}`,
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await send(await signed(), {
        url: `https://app.test${INTERNAL_ACCOUNTS_PATH}?secret=x`,
      })
    ).status,
  ).toBe(401);
  expect((await send({ padding: "x".repeat(5000) })).status).toBe(413);
  expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0 });
  expect(
    await env.DB.prepare(
      "SELECT count(*) AS count FROM internal_account_nonce",
    ).first(),
  ).toEqual({ count: 0 });
});
it("rejects concurrent replay and exposes no raw errors or password logs on D1 failure", async () => {
  const envelope = await signed();
  const responses = await Promise.all([send(envelope), send(envelope)]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await env.DB.prepare(
    "ALTER TABLE internal_account_nonce RENAME TO unavailable_nonce",
  ).run();
  try {
    const response = await send(await signed());
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ state: "unknown" });
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  } finally {
    await env.DB.prepare(
      "ALTER TABLE unavailable_nonce RENAME TO internal_account_nonce",
    ).run();
  }
  expect(await inspectFirstUser({ ...env })).toMatchObject({
    state: "created",
  });
});

it("fences an old owner even before its replacement inserts a user", async () => {
  const stale = crypto.randomUUID();
  const current = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO first_user_claim VALUES (1, ?, 'stale@example.com', 'Stale', 0, 0)",
  )
    .bind(stale)
    .run();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM first_user_claim WHERE expires_at = 0"),
    env.DB.prepare(
      "INSERT INTO first_user_claim VALUES (1, ?, 'current@example.com', 'Current', ?, 0)",
    ).bind(current, Date.now() + 60_000),
  ]);
  await expect(
    createAuth(env, stale).api.createUser({
      body: {
        email: "stale@example.com",
        name: "Stale",
        password: input.password,
      },
    }),
  ).rejects.toThrow();
  expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0 });
  await createAuth(env, current).api.createUser({
    body: {
      email: "current@example.com",
      name: "Current",
      password: input.password,
    },
  });
  expect(await status()).toMatchObject({
    state: "created",
    user: { email: "current@example.com" },
  });
});

it("rechecks signature expiry at D1 admission if verification's clock has become stale", async () => {
  const now = Date.now();
  const envelope = await signed("create", input, {
    issued_at: now - 10_000,
    expires_at: now - 1000,
  });
  const clock = vi.spyOn(Date, "now").mockReturnValue(now - 5000);
  try {
    expect((await send(envelope)).status).toBe(401);
    expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0 });
  } finally {
    clock.mockRestore();
  }
});

it("requires identity and exact password equivalence before declaring a replayed submission created", async () => {
  await send(await signed());
  expect(await (await send(await signed())).json()).toMatchObject({
    state: "created",
  });
  for (const changed of [
    { email: "other@example.com" },
    { name: "Other" },
    { password: input.password.trim() },
  ]) {
    expect(
      await (
        await send(await signed("create", { ...input, ...changed }))
      ).json(),
    ).toEqual({ state: "unavailable" });
  }
  expect(await status()).toMatchObject({
    state: "created",
    user: { email: "first@example.com" },
  });
  expect(await counts()).toEqual({ users: 1, accounts: 1, sessions: 0 });
});

it("bounds corrupt stored identities and password hashes and keeps their state unknown", async () => {
  await send(await signed());
  await env.DB.prepare("UPDATE account SET password = ?")
    .bind("x".repeat(10000))
    .run();
  expect(await status()).toEqual({ state: "unknown" });
  expect(await (await send(await signed())).json()).toEqual({
    state: "unknown",
  });
  await env.DB.prepare("UPDATE first_user_claim SET email = ?")
    .bind(`first@example.com${" ".repeat(10000)}`)
    .run();
  expect(await status()).toEqual({ state: "unknown" });
});

it("does not replace corrupt expired empty markers", async () => {
  for (const [token, email] of [
    ["", "first@example.com"],
    ["not-a-uuid", "first@example.com"],
    [crypto.randomUUID(), "invalid"],
  ]) {
    await env.DB.prepare("DELETE FROM first_user_claim").run();
    await env.DB.prepare(
      "INSERT INTO first_user_claim VALUES (1, ?, ?, 'First', 0, 0)",
    )
      .bind(token, email)
      .run();
    expect(await status()).toEqual({ state: "unknown" });
    expect(await (await send(await signed())).json()).toEqual({
      state: "unknown",
    });
    expect(
      await env.DB.prepare("SELECT token FROM first_user_claim").first(),
    ).toEqual({ token });
  }
  expect(await counts()).toEqual({ users: 0, accounts: 0, sessions: 0 });
});
