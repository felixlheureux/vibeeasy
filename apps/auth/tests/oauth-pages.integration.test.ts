import { createHash } from "node:crypto";
import { newUuidV7 } from "@vibeeasy/contracts";
import {
  type ConnectedDatabase,
  type ConnectedDatabaseHandle,
  createBetaAdmission,
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, inject, it } from "vitest";
import { startOAuthWorker } from "./support/oauth-worker.js";

const base = "http://localhost:8788";
const resource = "http://localhost:8787/mcp";
const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
let db: ConnectedDatabase;
let dbHandle: ConnectedDatabaseHandle;
const email = `oauth-${newUuidV7()}@example.invalid`;
const otherEmail = `oauth-switch-${newUuidV7()}@example.invalid`;
let otherSession: string;
const password = "a-long-test-password";
let worker: Awaited<ReturnType<typeof startOAuthWorker>>;
let session: string;
const bindings = new Map<string, string>();
const request = (
  path: string,
  init?: Parameters<typeof worker.dispatchFetch>[1],
) => worker.dispatchFetch(`${base}${path}`, { ...init, redirect: "manual" });
const cookie = (response: { headers: Headers }) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
const post = (
  path: string,
  fields: Record<string, string>,
  cookies = session,
  origin = base,
) =>
  request(path, {
    method: "POST",
    headers: { Origin: origin, Cookie: cookies },
    body: new URLSearchParams({
      ...(path === "/consent"
        ? { account_binding: bindings.get(fields.handle ?? "") ?? "" }
        : {}),
      ...fields,
    }),
  });
function query(clientId: string, extra: Record<string, string> = {}) {
  return new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback,
    response_type: "code",
    scope: "projects:read offline_access",
    resource,
    state: "owned-state",
    code_challenge: createHash("sha256")
      .update("a".repeat(43))
      .digest("base64url"),
    code_challenge_method: "S256",
    ...extra,
  });
}
async function consent(clientId: string, sessionCookies = session) {
  const response = await request(`/authorize?${query(clientId)}`, {
    headers: { Cookie: sessionCookies },
  });
  expect(response.status).toBe(200);
  const html = await response.text();
  const handle = /name="handle" value="([^"]+)"/.exec(html)?.[1];
  if (!handle) throw new Error("Consent handle missing");
  const binding = /name="account_binding" value="([^"]+)"/.exec(html)?.[1];
  if (!binding) throw new Error("Account binding missing");
  bindings.set(handle, binding);
  return {
    html,
    handle,
    binding,
    cookies: `${sessionCookies}; ${cookie(response)}`,
  };
}

beforeAll(async () => {
  dbHandle = await createConnectedDatabase(inject("databaseUrl"));
  db = dbHandle.db;
  worker = await startOAuthWorker(inject("databaseUrl"));
  await createBetaAdmission(db, { email });
  const response = await post("/sign-up", { email, password }, "");
  expect(response.status).toBe(200);
  session = cookie(response);
  expect(session).toContain("session_token");
  await createBetaAdmission(db, { email: otherEmail });
  const otherSignup = await post(
    "/sign-up",
    { email: otherEmail, password },
    "",
  );
  expect(otherSignup.status).toBe(200);
  otherSession = cookie(otherSignup);
});
afterAll(async () => {
  await worker?.dispose();
  for (const actorEmail of [email, otherEmail]) {
    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, actorEmail),
    });
    if (user) {
      const workspace = await resolveUserWorkspace(db, user.id);
      if (workspace)
        await db
          .delete(schema.workspaces)
          .where(eq(schema.workspaces.id, workspace.id));
      await db.delete(schema.user).where(eq(schema.user.id, user.id));
    }
    await db
      .delete(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.email, actorEmail));
  }
  await dbHandle.close();
});

it("mounts provider discovery without a Better Auth JWKS endpoint", async () => {
  const response = await request("/.well-known/oauth-authorization-server");
  expect(await response.json()).toMatchObject({
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    client_id_metadata_document_supported: true,
  });
  expect((await request("/api/auth/jwks")).status).toBe(404);
  expect((await request("/.well-known/oauth-protected-resource")).status).toBe(
    404,
  );
});

it.each(["none", "client_secret_post", "cimd"])(
  "authorizes %s via stored consent and exchanges a provider code",
  async (method) => {
    let clientId = "https://chatgpt.com/oauth/client.json";
    let secret: string | undefined;
    if (method !== "cimd") {
      const response = await request("/oauth/register", {
        method: "POST",
        body: JSON.stringify({
          client_name: '<script>alert("client")</script>',
          redirect_uris: [callback],
          token_endpoint_auth_method: method,
        }),
        headers: { "Content-Type": "application/json" },
      });
      expect(response.status).toBe(201);
      const client = (await response.json()) as {
        client_id: string;
        client_secret?: string;
      };
      clientId = client.client_id;
      secret = client.client_secret;
    }
    const first = await request(`/authorize?${query(clientId)}`);
    expect(first.status).toBe(303);
    const location = new URL(first.headers.get("Location") ?? "", base);
    expect(location.pathname).toBe("/sign-in");
    const login = await post(
      "/sign-in",
      { oauth_query: location.search.slice(1), email, password },
      "",
    );
    expect(login.status).toBe(303);
    expect(login.headers.get("Location")).toBe(`/authorize${location.search}`);
    expect(cookie(login)).toContain("session_token");
    const page = await consent(clientId);
    expect(page.html).toContain("chatgpt.com");
    expect(page.html).toContain("projects:read");
    expect(page.html).not.toContain('name="oauth_query"');
    expect(page.html).not.toContain('<script>alert("client")</script>');
    if (method === "cimd") expect(page.html).toContain("Published by");
    const foreign = await post(
      "/consent",
      { handle: page.handle, decision: "approve" },
      page.cookies,
      "https://foreign.example.com",
    );
    expect(foreign.status).toBe(403);
    for (const [handle, cookies] of [
      [`${page.handle}x`, page.cookies],
      [page.handle, session],
    ] as const) {
      const bad = await post(
        "/consent",
        { handle, decision: "approve" },
        cookies,
      );
      expect(bad.status).toBe(400);
      expect(bad.headers.get("Location")).toBeNull();
    }
    const approved = await post(
      "/consent",
      {
        handle: page.handle,
        decision: "approve",
        redirect_uri: "https://attacker.example.com",
        scope: "projects:write",
      },
      page.cookies,
    );
    expect(approved.status).toBe(200);
    const redirect = new URL(approved.headers.get("Location") ?? "");
    expect(redirect.origin).toBe(new URL(callback).origin);
    expect(redirect.searchParams.get("iss")).toBe(base);
    expect(redirect.searchParams.get("state")).toBe("owned-state");
    expect(
      (
        await post(
          "/consent",
          { handle: page.handle, decision: "approve" },
          page.cookies,
        )
      ).status,
    ).toBe(400);
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      code: redirect.searchParams.get("code") ?? "",
      code_verifier: "a".repeat(43),
      redirect_uri: callback,
      resource,
      ...(secret ? { client_secret: secret } : {}),
    });
    const token = await request("/oauth/token", { method: "POST", body });
    expect(token.status).toBe(200);
    expect(await token.json()).toMatchObject({
      access_token: expect.any(String),
      scope: "projects:read offline_access",
      resource,
    });
    expect((await request("/oauth/token", { method: "POST", body })).ok).toBe(
      false,
    );
    const invalidExchanges: Record<string, string>[] = [
      { code_verifier: "wrong-verifier" },
      { redirect_uri: "https://chatgpt.com/wrong-callback" },
      { resource: "https://other.example.com/mcp" },
      ...(secret ? [{ client_secret: "wrong-secret" }] : []),
    ];
    for (const changed of invalidExchanges) {
      const fresh = await consent(clientId);
      const approvedFresh = await post(
        "/consent",
        { handle: fresh.handle, decision: "approve" },
        fresh.cookies,
      );
      const freshCode = new URL(
        approvedFresh.headers.get("Location") ?? "",
      ).searchParams.get("code");
      if (!freshCode) throw new Error("Provider authorization code missing");
      const invalidBody = new URLSearchParams(body);
      invalidBody.set("code", freshCode);
      for (const [name, value] of Object.entries(changed))
        invalidBody.set(name, value);
      expect(
        (await request("/oauth/token", { method: "POST", body: invalidBody }))
          .ok,
      ).toBe(false);
    }
    const deniedPage = await consent(clientId);
    const denied = await post(
      "/consent",
      { handle: deniedPage.handle, decision: "deny" },
      deniedPage.cookies,
    );
    const deniedUrl = new URL(denied.headers.get("Location") ?? "");
    expect(deniedUrl.searchParams.get("error")).toBe("access_denied");
    expect(deniedUrl.searchParams.get("state")).toBe("owned-state");
    expect(deniedUrl.searchParams.get("iss")).toBe(base);
  },
);

it("fails locally for unknown clients, invalid redirects and metadata outage; redirects only trusted protocol errors", async () => {
  for (const q of [
    query("unknown"),
    query("https://metadata.example.com/unavailable.json"),
    query("https://chatgpt.com/oauth/client.json", {
      redirect_uri: "https://attacker.example.com",
    }),
  ]) {
    const response = await request(`/authorize?${q}`);
    expect(response.status).toBe(400);
    expect(response.headers.get("Location")).toBeNull();
  }
  for (const extra of [
    { scope: "admin:root" },
    { resource: "https://other.example.com/mcp" },
    { code_challenge_method: "plain" },
  ] as Record<string, string>[]) {
    const response = await request(
      `/authorize?${query("https://chatgpt.com/oauth/client.json", extra)}`,
    );
    expect(response.status).toBe(302);
    const target = new URL(response.headers.get("Location") ?? "");
    expect(target.origin).toBe("https://chatgpt.com");
    expect(target.searchParams.get("error")).toBeTruthy();
    expect(target.searchParams.get("iss")).toBe(base);
  }
});

it("fails closed when the provider transaction has expired/disappeared and when human identity is absent", async () => {
  const page = await consent("https://chatgpt.com/oauth/client.json");
  const kv = await worker.getKVNamespace("OAUTH_KV");
  const key = `transaction:${createHash("sha256").update(page.handle).digest("hex")}`;
  const stored = await kv.get(key);
  expect(stored).toBeTruthy();
  expect(stored).not.toContain("owned-state");
  const record = (await kv.list({ prefix: key })).keys.find(
    (entry) => entry.name === key,
  );
  // The pinned provider gives this transaction ten minutes. No sleeps or longer owning clocks.
  expect(record?.expiration).toBeGreaterThan(Math.floor(Date.now() / 1000));
  expect(record?.expiration).toBeLessThanOrEqual(
    Math.floor(Date.now() / 1000) + 600,
  );
  await kv.delete(key); // deterministic expiry boundary: the provider sees the same missing KV record
  const expired = await post(
    "/consent",
    { handle: page.handle, decision: "approve" },
    page.cookies,
  );
  expect(expired.status).toBe(400);
  expect(expired.headers.get("Location")).toBeNull();
  const unsigned = await post(
    "/consent",
    { handle: page.handle, decision: "approve" },
    "",
  );
  expect(unsigned.status).toBe(401);
  const invalidLogin = await post(
    "/sign-in",
    { oauth_query: query("unknown").toString(), email, password },
    "",
  );
  expect(invalidLogin.status).toBe(400);
  expect(cookie(invalidLogin)).toBe("");
});

it("shows the current account and safely switches the native continuation without losing the OAuth request", async () => {
  const login = await post("/sign-in", { email, password }, "");
  const current = cookie(login);
  const q = query("https://chatgpt.com/oauth/client.json").toString();
  const continuation = await request(`/sign-in?${q}`, {
    headers: { Cookie: current },
  });
  expect(await continuation.text()).toContain(email);
  const invalid = await post(
    "/sign-out",
    { oauth_query: query("unknown").toString() },
    current,
  );
  expect(invalid.status).toBe(400);
  expect(
    await (
      await request(`/sign-in?${q}`, { headers: { Cookie: current } })
    ).text(),
  ).toContain(email);
  const switched = await post("/sign-out", { oauth_query: q }, current);
  expect(switched.status).toBe(303);
  expect(switched.headers.get("Location")).toBe(`/sign-in?${q}`);
  expect(switched.headers.getSetCookie().join(" ")).toContain("Max-Age=0");
  const signedOut = await request("/sign-in", { headers: { Cookie: current } });
  expect(await signedOut.text()).not.toContain("Signed in as");
  expect((await post("/sign-out", { oauth_query: q }, current)).status).toBe(
    303,
  );
  expect((await request("/sign-out")).status).toBe(404);
});

it("binds consent to the shown account and switches through fresh consent before issuing a token for the new account", async () => {
  const clientId = "https://chatgpt.com/oauth/client.json";
  const login = await post("/sign-in", { email, password }, "");
  const current = cookie(login);
  const original = await consent(clientId, current);
  expect(original.html).toContain(email);
  expect(original.html).toContain("Signed in as");
  const kv = await worker.getKVNamespace("OAUTH_KV");
  const grantsBefore = (await kv.list({ prefix: "grant:" })).keys.map(
    (key) => key.name,
  );
  const changedAccount = original.cookies.replace(current, otherSession);
  for (const decision of ["approve", "deny", "switch"]) {
    expect(
      (
        await post(
          "/consent",
          { handle: original.handle, decision },
          changedAccount,
        )
      ).status,
    ).toBe(400);
  }
  expect(
    (
      await post(
        "/consent",
        {
          handle: original.handle,
          decision: "approve",
          account_binding: "0".repeat(64),
        },
        original.cookies,
      )
    ).status,
  ).toBe(400);
  const switched = await post(
    "/consent",
    {
      handle: original.handle,
      decision: "switch",
      oauth_query: query("unknown").toString(),
      redirect_uri: "https://attacker.example.invalid",
      scope: "projects:write",
    },
    original.cookies,
  );
  expect(switched.status).toBe(303);
  const target = new URL(switched.headers.get("Location") ?? "", base);
  expect(target.pathname).toBe("/sign-in");
  expect(Object.fromEntries(target.searchParams)).toEqual(
    Object.fromEntries(query(clientId)),
  );
  expect(
    (await kv.list({ prefix: "grant:" })).keys.map((key) => key.name),
  ).toEqual(grantsBefore);
  expect(
    (
      await post(
        "/consent",
        { handle: original.handle, decision: "approve" },
        original.cookies,
      )
    ).status,
  ).toBe(401);
  const relogin = await post(
    "/sign-in",
    { email: otherEmail, password, oauth_query: target.search.slice(1) },
    "",
  );
  expect(relogin.status).toBe(303);
  const nextSession = cookie(relogin);
  const fresh = await consent(clientId, nextSession);
  expect(fresh.html).toContain(otherEmail);
  expect(fresh.html).not.toContain(`>${email}<`);
  expect(fresh.handle).not.toBe(original.handle);
  const stale = await post(
    "/consent",
    { handle: original.handle, decision: "approve" },
    original.cookies.replace(current, nextSession),
  );
  expect(stale.status).toBe(400);
  const approved = await post(
    "/consent",
    { handle: fresh.handle, decision: "approve" },
    fresh.cookies,
  );
  expect(approved.status).toBe(200);
  const code = new URL(approved.headers.get("Location") ?? "").searchParams.get(
    "code",
  );
  const exchanged = await request("/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      code: code ?? "",
      code_verifier: "a".repeat(43),
      redirect_uri: callback,
      resource,
    }),
  });
  expect(exchanged.status).toBe(200);
  const token = (await exchanged.json()) as { access_token: string };
  // Miniflare exposes the real entrypoint RPC, but its Fetcher declaration omits custom methods.
  const authWorker = (await worker.getWorker(
    "auth-oauth-fixture",
  )) as unknown as Pick<
    import("../src/entrypoint.js").default,
    "validateToken"
  >;
  const validated = await authWorker.validateToken(
    resource,
    token.access_token,
  );
  const otherUser = await db.query.user.findFirst({
    where: eq(schema.user.email, otherEmail),
  });
  expect(validated?.userId).toBe(otherUser?.id);
});
