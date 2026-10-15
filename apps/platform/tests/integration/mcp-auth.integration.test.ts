import { createHash } from "node:crypto";
import { discoverOAuthServerInfo } from "@modelcontextprotocol/client";
import {
  formatProjectId,
  newUuidV7,
  PublicErrorSchema,
} from "@vibeeasy/contracts";
import {
  createBetaAdmission,
  createConnectedDatabase,
  resolveUserWorkspace,
  schema,
} from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, inject, it } from "vitest";
import { startOAuthWorker } from "../../../auth/tests/support/oauth-worker.js";

const authBase = "http://localhost:8788";
const platformBase = "http://localhost:8787";
const resource = `${platformBase}/mcp`;
const dbHandle = await createConnectedDatabase({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const db = dbHandle.db;
const email = `split-oauth-${newUuidV7()}@example.invalid`;
const foreignId = newUuidV7();
let worker: Awaited<ReturnType<typeof startOAuthWorker>>;
let session: string;
let owner: string;
let clientId: string;
let token: string;
let refresh: string;
const responses = new Set<Response>();
const cookie = (response: { headers: Headers }) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
async function auth(path: string, init?: RequestInit) {
  const response = await (await worker.getWorker("auth-oauth-fixture")).fetch(
    `${authBase}${path}`,
    { ...init, redirect: "manual" },
  );
  responses.add(response);
  return response;
}
async function platform(path: string, init?: RequestInit) {
  const response = await (
    await worker.getWorker("platform-oauth-fixture")
  ).fetch(`${platformBase}${path}`, init);
  responses.add(response);
  return response;
}
async function mcp(method: string, params: object = {}, bearer = token) {
  return platform("/mcp", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearer}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
      "MCP-Method": method,
      ...(method === "tools/call"
        ? { "Mcp-Name": (params as { name: string }).name }
        : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
}

beforeAll(async () => {
  worker = await startOAuthWorker(
    inject("databaseUrl"),
    authBase,
    resource,
    true,
  );
  await createBetaAdmission(db, { email });
  const signup = await auth("/api/auth/sign-up/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: authBase },
    body: JSON.stringify({
      name: "Split Worker actor",
      email,
      password: "a-long-test-password",
    }),
  });
  expect(signup.status).toBe(200);
  session = cookie(signup);
  const actor = await db.query.user.findFirst({
    where: eq(schema.user.email, email),
  });
  if (!actor) throw new Error("Fixture signup did not persist an actor");
  owner = actor.id;
  // A real foreign-owned Project proves OAuth identity does not replace ownership.
  await db.insert(schema.user).values({
    id: foreignId,
    name: "Foreign owner",
    email: `${foreignId}@example.invalid`,
  });
  await db
    .insert(schema.workspaces)
    .values({ id: foreignId, name: "Foreign workspace", slug: foreignId });
  await db
    .insert(schema.workspaceMembers)
    .values({ workspaceId: foreignId, userId: foreignId, role: "owner" });
  await db.insert(schema.projects).values({
    databaseEnabled: true,
    id: foreignId,
    workspaceId: foreignId,
    name: "Foreign Project",
    slug: "foreign",
  });
  const registered = await auth("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Split Worker proof",
      redirect_uris: ["http://localhost:39487/callback"],
      token_endpoint_auth_method: "none",
    }),
  });
  expect(registered.status).toBe(201);
  clientId = ((await registered.json()) as { client_id: string }).client_id;
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: "http://localhost:39487/callback",
    scope: "projects:read offline_access",
    resource,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256")
      .update("a".repeat(43))
      .digest("base64url"),
  });
  const consent = await auth(`/authorize?${query}`, {
    headers: { Cookie: session },
  });
  expect(consent.status).toBe(200);
  const consentHtml = await consent.text();
  const handle = /name="handle" value="([^"]+)"/.exec(consentHtml)?.[1];
  const accountBinding = /name="account_binding" value="([^"]+)"/.exec(
    consentHtml,
  )?.[1];
  if (!accountBinding) throw new Error("Missing consent account binding");
  if (!handle) throw new Error("Missing consent handle");
  const approved = await auth("/consent", {
    method: "POST",
    headers: { Origin: authBase, Cookie: `${session}; ${cookie(consent)}` },
    body: new URLSearchParams({
      handle,
      account_binding: accountBinding,
      decision: "approve",
    }),
  });
  expect(approved.status).toBe(200);
  const callback = new URL(approved.headers.get("Location") ?? "");
  const exchanged = await auth("/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: "http://localhost:39487/callback",
      code: callback.searchParams.get("code") ?? "",
      code_verifier: "a".repeat(43),
      resource,
    }),
  });
  expect(exchanged.status).toBe(200);
  const credentials = (await exchanged.json()) as {
    access_token: string;
    refresh_token: string;
  };
  token = credentials.access_token;
  refresh = credentials.refresh_token;
});

afterAll(async () => {
  // Status/header-only assertions still own their unread runtime response bodies.
  for (const response of responses)
    if (!response.bodyUsed) await response.body?.cancel();
  responses.clear();
  await worker?.dispose();
  await db.delete(schema.workspaces).where(eq(schema.workspaces.id, foreignId));
  await db.delete(schema.user).where(eq(schema.user.id, foreignId));
  if (owner) {
    const workspace = await resolveUserWorkspace(db, owner);
    if (workspace)
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspace.id));
    await db.delete(schema.user).where(eq(schema.user.id, owner));
  }
  await db
    .delete(schema.betaAdmissions)
    .where(eq(schema.betaAdmissions.email, email));
  await dbHandle.close();
});

it("proves provider discovery across two origins with the official MCP client", async () => {
  const challenge = await platform("/mcp", { method: "POST" });
  expect(challenge.status).toBe(401);
  expect(challenge.headers.get("WWW-Authenticate")).toContain(
    `${platformBase}/.well-known/oauth-protected-resource/mcp`,
  );
  const info = await discoverOAuthServerInfo(resource, {
    fetchFn: async (input, init) => {
      const request = new Request(input, init);
      const binding = await worker.getWorker(
        new URL(request.url).origin === authBase
          ? "auth-oauth-fixture"
          : "platform-oauth-fixture",
      );
      return binding.fetch(request);
    },
  });
  expect(info.authorizationServerUrl).toBe(authBase);
  expect(info.resourceMetadata?.resource).toBe(resource);
  expect(info.resourceMetadata?.scopes_supported).toBeUndefined();
  expect(info.authorizationServerMetadata?.token_endpoint).toBe(
    `${authBase}/oauth/token`,
  );
});

it("maps real Auth RPC identity/scopes and preserves human REST sessions", async () => {
  const response = await mcp("tools/call", {
    name: "projects.list",
    arguments: {},
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    result: { structuredContent: { projects: [] } },
  });
  const identity = await platform("/v1/control-panel/identity", {
    headers: { Cookie: session },
  });
  expect(identity.status).toBe(200);
});

it("denies missing operation scope before mutation and denies foreign Project ownership", async () => {
  const denied = await mcp("tools/call", {
    name: "projects.rename",
    arguments: {
      project_id: formatProjectId(foreignId),
      name: "Must not rename",
    },
  });
  expect(denied.status).toBe(200);
  expect(await denied.json()).toMatchObject({
    result: {
      isError: true,
      content: [
        {
          type: "text",
          text: "access token is missing required scope: projects:write",
        },
      ],
    },
  });
  const own = await resolveUserWorkspace(db, owner);
  if (!own) throw new Error("Owned Workspace missing");
  expect(
    await db.query.projects.findMany({
      where: eq(schema.projects.workspaceId, own.id),
    }),
  ).toHaveLength(0);
  const foreign = await mcp("tools/call", {
    name: "projects.inspect",
    arguments: { project_id: formatProjectId(foreignId) },
  });
  expect(foreign.status).toBe(200);
  const rejection = (await foreign.json()) as {
    result: { isError: boolean; content: { text: string }[] };
  };
  expect(rejection.result.isError).toBe(true);
  expect(
    PublicErrorSchema.parse(
      JSON.parse(rejection.result.content[0]?.text ?? "{}"),
    ),
  ).toMatchObject({ code: "workspace.not_found" });
});

it("rejects unknown tokens and noncanonical request origins", async () => {
  expect((await mcp("tools/list", {}, "unknown-token")).status).toBe(401);
  const binding = await worker.getWorker("platform-oauth-fixture");
  expect(
    (
      await binding.fetch("http://127.0.0.1:8787/mcp", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      })
    ).status,
  ).toBe(404);
});

it.each(["wrong-audience", "expired", "validation-unavailable"])(
  "fails closed across Auth RPC for %s provider state",
  async (kind) => {
    // Fault only the exact owned KV record; the real provider and RPC still validate it.
    const { OAUTH_KV: kv } = await worker.getBindings<{
      OAUTH_KV: KVNamespace;
    }>("auth-oauth-fixture");
    const records = await kv.list({ prefix: `token:${owner}:`, limit: 10 });
    expect(records.keys).toHaveLength(1);
    const key = records.keys[0]?.name;
    if (!key) throw new Error("Owned token key missing");
    const original = await kv.get(key);
    if (!original) throw new Error("Owned access token record missing");
    try {
      const record = JSON.parse(original);
      const altered =
        kind === "validation-unavailable"
          ? "{"
          : JSON.stringify({
              ...record,
              ...(kind === "expired"
                ? { expiresAt: 1 }
                : { audience: "http://localhost:9999/mcp" }),
            });
      await kv.put(key, altered);
      const response = await mcp("tools/list");
      expect(response.status).toBe(
        kind === "validation-unavailable" ? 503 : 401,
      );
      if (kind !== "validation-unavailable")
        expect(response.headers.get("WWW-Authenticate")).toContain(
          'error="invalid_token"',
        );
      expect(await response.text()).not.toContain(token);
    } finally {
      await kv.put(key, original);
    }
    expect((await mcp("tools/list")).status).toBe(200);
  },
);

it("refreshes within the exact resource and observes real revocation through the binding", async () => {
  const refreshed = await auth("/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: clientId,
      refresh_token: refresh,
      resource,
    }),
  });
  expect(refreshed.status).toBe(200);
  const value = (await refreshed.json()) as { access_token: string };
  expect((await mcp("tools/list", {}, value.access_token)).status).toBe(200);
  const revoked = await auth("/oauth/token", {
    method: "POST",
    body: new URLSearchParams({
      token: value.access_token,
      client_id: clientId,
    }),
  });
  expect(revoked.status).toBe(200);
  expect((await mcp("tools/list", {}, value.access_token)).status).toBe(401);
});
