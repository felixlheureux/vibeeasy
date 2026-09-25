import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { createBetaAdmission, createDb, schema } from "@vibeeasy/db";
import { encodeId, newUuidV7 } from "@vibeeasy/protocol";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import authApp from "../../../auth/src/index.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));

import app from "../../src/index.js";

const authBase = "http://127.0.0.1:8788";
const platformBase = "http://localhost:8787";
const resource = `${platformBase}/mcp`;

const authEnv = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: authBase,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: resource,
} as never;

const platformEnv = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: authBase,
  AUTH_ISSUER_URL: `${authBase}/api/auth`,
  AUTH_JWKS_URL: `${authBase}/api/auth/jwks`,
  MCP_RESOURCE_URL: resource,
} as never;

const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const email = `oauth-mcp-${newUuidV7()}@example.invalid`;
const password = "a-long-test-password";
const callback = "http://127.0.0.1:39487/callback";

function sessionCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("MCP token verification across auth boundary", () => {
  const authHttpServer = createServer(async (incoming, outgoing) => {
    const url = new URL(incoming.url ?? "/", authBase);
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (value) {
        if (Array.isArray(value)) {
          for (const v of value) headers.append(key, v);
        } else {
          headers.set(key, value);
        }
      }
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    }
    const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    const request = new Request(url, {
      method: incoming.method,
      headers,
      body,
    });
    const response = await authApp.request(request, {}, authEnv);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    const responseBody = await response.arrayBuffer();
    outgoing.end(Buffer.from(responseBody));
  });

  beforeAll(async () => {
    await createBetaAdmission(db, { email });
    await new Promise<void>((resolve) =>
      authHttpServer.listen(8788, "127.0.0.1", resolve),
    );
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      authHttpServer.close((error) => (error ? reject(error) : resolve())),
    );
    await db
      .delete(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.email, email));
    await db.delete(schema.user).where(eq(schema.user.email, email));
    await db.$client.end();
  });

  it("mints token on auth worker and validates on platform /mcp", async () => {
    // 1. Sign up on Auth Worker
    const signup = await authApp.request(
      `${authBase}/api/auth/sign-up/email`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: authBase },
        body: JSON.stringify({ name: "MCP test actor", email, password }),
      },
      authEnv,
    );
    expect(signup.status).toBe(200);
    const ownerCookie = sessionCookie(signup);

    // 2. Create client on Auth Worker
    const clientResponse = await authApp.request(
      `${authBase}/api/auth/oauth2/create-client`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: authBase,
          Cookie: ownerCookie,
        },
        body: JSON.stringify({
          client_name: "Local agent",
          redirect_uris: [callback],
          application_type: "native",
          token_endpoint_auth_method: "none",
          scope: "apps:read workspace:read",
        }),
      },
      authEnv,
    );
    expect(clientResponse.status).toBe(201);
    const client = (await clientResponse.json()) as { client_id: string };

    // 3. Authorize with PKCE binding to platform /mcp
    const verifier = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll(
      "-",
      "",
    );
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authQuery = new URLSearchParams({
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: callback,
      scope: "apps:read workspace:read",
      state: crypto.randomUUID(),
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource,
    });
    const authReq = await authApp.request(
      `${authBase}/api/auth/oauth2/authorize?${authQuery}`,
      {},
      authEnv,
    );
    const signInUrl = new URL(authReq.headers.get("location") ?? "", authBase);
    const signedIn = await authApp.request(
      `${authBase}/sign-in`,
      {
        method: "POST",
        headers: {
          Origin: authBase,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          oauth_query: signInUrl.search.slice(1),
          email,
          password,
        }),
      },
      authEnv,
    );
    const userCookie = sessionCookie(signedIn);
    const consentUrl = new URL(
      signedIn.headers.get("location") ?? "",
      authBase,
    );
    const approved = await authApp.request(
      `${authBase}/consent`,
      {
        method: "POST",
        headers: {
          Origin: authBase,
          Cookie: userCookie,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          oauth_query: consentUrl.search.slice(1),
          decision: "approve",
        }),
      },
      authEnv,
    );
    const code = new URL(
      approved.headers.get("location") ?? "",
    ).searchParams.get("code");
    expect(code).toBeTruthy();

    // 4. Exchange code for access token on Auth Worker
    const tokenResponse = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          code: code ?? "",
          code_verifier: verifier,
          redirect_uri: callback,
          resource,
        }),
      },
      authEnv,
    );
    expect(tokenResponse.status).toBe(200);
    const { access_token } = (await tokenResponse.json()) as {
      access_token: string;
    };
    expect(access_token).toBeTruthy();

    // 5. Test platform /mcp with this token!
    const mcpHeaders = {
      Authorization: `Bearer ${access_token}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2026-07-28",
    };
    const callMcp = (
      id: number,
      method: string,
      params: Record<string, unknown> = {},
    ) =>
      app.request(
        `${platformBase}/mcp`,
        {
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
        },
        platformEnv,
      );

    const list = await callMcp(1, "tools/list");
    expect(list.status, await list.clone().text()).toBe(200);
    expect(await list.text()).toContain("apps.list");

    // 6. Test scope enforcement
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

    // 7. Test invalid token rejected
    const badToken = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer invalid.token.payload",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(badToken.status).toBe(401);
  });
});
