import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7 } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../src/index.js";

const base = "http://localhost:8787";
const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: base,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
} as never;
const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const email = `oauth-${newUuidV7()}@example.invalid`;
const password = "a-long-test-password";
const callback = "http://127.0.0.1:39487/callback";

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${base}${path}`, init, env);
}

function sessionCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

async function authorize(clientId: string, scope: string) {
  const verifier = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll(
    "-",
    "",
  );
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: callback,
    scope,
    state: crypto.randomUUID(),
    code_challenge: challenge,
    code_challenge_method: "S256",
    resource: `${base}/mcp`,
  });
  const response = await request(`/api/auth/oauth2/authorize?${query}`);
  return { response, verifier };
}

async function submit(
  path: string,
  fields: Record<string, string>,
  cookie = "",
) {
  return request(path, {
    method: "POST",
    headers: {
      Origin: base,
      Cookie: cookie,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
  });
}

describe("MCP OAuth pages with PostgreSQL", () => {
  const jwksServer = createServer(async (incoming, outgoing) => {
    const response = await app.request(`${base}${incoming.url}`, {}, env);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  });

  beforeAll(async () => {
    await new Promise<void>((resolve) =>
      jwksServer.listen(8787, "127.0.0.1", resolve),
    );
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      jwksServer.close((error) => (error ? reject(error) : resolve())),
    );
    await db.delete(schema.user).where(eq(schema.user.email, email));
    await db.$client.end();
  });

  it("continues sign-in, denies or approves consent, and enforces MCP scopes", async () => {
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "OAuth test actor", email, password }),
    });
    expect(signup.status).toBe(200);
    const ownerCookie = sessionCookie(signup);
    expect(ownerCookie).toContain("session_token");

    const clientResponse = await request("/api/auth/oauth2/create-client", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        Cookie: ownerCookie,
      },
      body: JSON.stringify({
        client_name: "Local agent",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        scope: "apps:read workspace:read",
      }),
    });
    expect(clientResponse.status, await clientResponse.clone().text()).toBe(
      201,
    );
    const client = (await clientResponse.json()) as { client_id: string };
    expect(client.client_id).toBeTruthy();

    const first = await authorize(client.client_id, "apps:read");
    expect(first.response.status).toBe(302);
    const signInUrl = new URL(
      first.response.headers.get("location") ?? "",
      base,
    );
    expect(signInUrl.pathname).toBe("/sign-in");
    const signIn = await request(signInUrl.pathname + signInUrl.search);
    expect(await signIn.text()).toContain("Sign in to VibeEasy");
    const signedQuery = signInUrl.search.slice(1);
    const signedIn = await submit("/sign-in", {
      oauth_query: signedQuery,
      email,
      password,
    });
    expect(signedIn.status, await signedIn.clone().text()).toBe(302);
    const cookie = sessionCookie(signedIn);
    expect(cookie).toContain("session_token");
    const consentUrl = new URL(signedIn.headers.get("location") ?? "", base);
    expect(consentUrl.pathname).toBe("/consent");
    const consent = await request(consentUrl.pathname + consentUrl.search, {
      headers: { Cookie: cookie },
    });
    const html = await consent.text();
    expect(html).toContain("Local agent");
    expect(html).toContain("apps:read");

    const denied = await submit(
      "/consent",
      { oauth_query: consentUrl.search.slice(1), decision: "deny" },
      cookie,
    );
    expect(denied.status).toBe(303);
    expect(
      new URL(denied.headers.get("location") ?? "").searchParams.get("error"),
    ).toBe("access_denied");

    const second = await authorize(client.client_id, "apps:read");
    const secondSignIn = new URL(
      second.response.headers.get("location") ?? "",
      base,
    );
    const secondSignedIn = await submit("/sign-in", {
      oauth_query: secondSignIn.search.slice(1),
      email,
      password,
    });
    const secondCookie = sessionCookie(secondSignedIn);
    const secondConsent = new URL(
      secondSignedIn.headers.get("location") ?? "",
      base,
    );
    const approved = await submit(
      "/consent",
      { oauth_query: secondConsent.search.slice(1), decision: "approve" },
      secondCookie,
    );
    expect(approved.status).toBe(303);
    const code = new URL(
      approved.headers.get("location") ?? "",
    ).searchParams.get("code");
    expect(code).toBeTruthy();

    const tokenResponse = await request("/api/auth/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: client.client_id,
        code: code ?? "",
        code_verifier: second.verifier,
        redirect_uri: callback,
        resource: `${base}/mcp`,
      }),
    });
    expect(tokenResponse.status).toBe(200);
    const token = (await tokenResponse.json()) as { access_token: string };
    expect(typeof token.access_token, JSON.stringify(Object.keys(token))).toBe(
      "string",
    );
    expect(token.access_token.split(".").length).toBe(3);
    const payload = JSON.parse(
      atob(token.access_token.split(".")[1] ?? ""),
    ) as Record<string, unknown>;
    expect(payload).toHaveProperty("sub");
    const mcpHeaders = {
      Authorization: `Bearer ${token.access_token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
    };
    const callMcp = (
      id: number,
      method: string,
      params: Record<string, unknown> = {},
    ) =>
      request("/mcp", {
        method: "POST",
        headers: {
          ...mcpHeaders,
          "MCP-Method": method,
          ...(typeof params.name === "string"
            ? { "MCP-Name": params.name }
            : {}),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id,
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
    const list = await callMcp(1, "tools/list");
    expect(list.status, await list.clone().text()).toBe(200);
    expect(await list.text()).toContain("apps.list");

    const user = await db.query.user.findFirst({
      where: eq(schema.user.email, email),
    });
    const workspaceId = newUuidV7();
    await db.insert(schema.workspaces).values({
      id: workspaceId,
      name: "OAuth workspace",
      slug: `oauth-${workspaceId}`,
    });
    await db
      .insert(schema.workspaceMembers)
      .values({ workspaceId, userId: user?.id ?? "", role: "owner" });
    try {
      const tool = await callMcp(2, "tools/call", {
        name: "apps.list",
        arguments: { workspace_id: `wsp_${encodeId(workspaceId)}` },
      });
      expect(tool.status).toBe(200);
      expect(await tool.json()).toMatchObject({
        result: { structuredContent: { value: [] } },
      });
      const insufficient = await callMcp(3, "tools/call", {
        name: "apps.create",
        arguments: {
          workspace_id: `wsp_${encodeId(workspaceId)}`,
          name: "Denied",
          idempotency_key: crypto.randomUUID(),
        },
      });
      expect(await insufficient.json()).toMatchObject({
        result: {
          isError: true,
          content: [
            { text: "access token is missing required scope: apps:write" },
          ],
        },
      });
    } finally {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
    }
  });
});
