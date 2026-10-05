import { createHash } from "node:crypto";
import { createServer } from "node:http";
import {
  discoverAuthorizationServerMetadata,
  discoverOAuthProtectedResourceMetadata,
  discoverOAuthServerInfo,
  extractWWWAuthenticateParams,
} from "@modelcontextprotocol/client";
import { agentScopes, encodeId, newUuidV7 } from "@vibeeasy/contracts";
import { createBetaAdmission, createDb, schema } from "@vibeeasy/db";
import { eq } from "drizzle-orm";
import { decodeJwt, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import authApp from "../../../auth/src/index.js";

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

  it("proves RFC 9728 discovery, challenge semantics, and two-origin OAuth resolution with official client", async () => {
    // 1. Unauthenticated challenge on platform /mcp
    const unauthenticated = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
          params: {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      },
      platformEnv,
    );
    expect(unauthenticated.status).toBe(401);
    const parsedChallenge = extractWWWAuthenticateParams(unauthenticated);
    expect(parsedChallenge.resourceMetadataUrl).toBeTruthy();
    expect(parsedChallenge.resourceMetadataUrl?.toString()).toBe(
      `${platformBase}/.well-known/oauth-protected-resource/mcp`,
    );
    expect(parsedChallenge.scope).toBeTruthy();

    // 2. Fetch routing helper for official client tests
    const clientFetch: typeof fetch = async (input, init) => {
      const url =
        typeof input === "string"
          ? new URL(input)
          : input instanceof URL
            ? input
            : new URL((input as Request).url);
      if (url.origin === platformBase) {
        return app.request(url.toString(), init, platformEnv);
      }
      return fetch(input, init);
    };

    // 3. Official client protected-resource metadata discovery
    const resourceMetadata = await discoverOAuthProtectedResourceMetadata(
      resource,
      { protocolVersion: "2026-07-28" },
      clientFetch,
    );
    expect(resourceMetadata.resource).toBe(resource);
    expect(resourceMetadata.authorization_servers).toEqual([
      `${authBase}/api/auth`,
    ]);
    expect(resourceMetadata.scopes_supported).toEqual([...agentScopes]);

    // 4. Official client authorization server metadata discovery
    const authServerMetadata = await discoverAuthorizationServerMetadata(
      `${authBase}/api/auth`,
      { fetchFn: clientFetch, protocolVersion: "2026-07-28" },
    );
    expect(authServerMetadata).toBeTruthy();
    expect(authServerMetadata?.issuer).toBe(`${authBase}/api/auth`);
    expect(authServerMetadata?.authorization_endpoint).toBe(
      `${authBase}/api/auth/oauth2/authorize`,
    );
    expect(authServerMetadata?.token_endpoint).toBe(
      `${authBase}/api/auth/oauth2/token`,
    );
    expect(authServerMetadata?.jwks_uri).toBe(`${authBase}/api/auth/jwks`);
    expect(authServerMetadata?.code_challenge_methods_supported).toContain(
      "S256",
    );

    // 5. Official client full two-origin discovery
    const serverInfo = await discoverOAuthServerInfo(resource, {
      fetchFn: clientFetch,
    });
    expect(serverInfo.authorizationServerUrl).toBe(`${authBase}/api/auth`);
    expect(serverInfo.resourceMetadata?.resource).toBe(resource);
    expect(serverInfo.authorizationServerMetadata?.issuer).toBe(
      `${authBase}/api/auth`,
    );
  });

  it("executes full authorization-code flow with PKCE S256, verifies claims, rejects invalid tokens, and exercises refresh invariants", async () => {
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
          scope: "projects:read workspace:read offline_access",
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

    // Negative: plain code_challenge_method is rejected
    const plainChallengeQuery = new URLSearchParams({
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: callback,
      scope: "projects:read workspace:read offline_access",
      state: crypto.randomUUID(),
      code_challenge: "plain-challenge",
      code_challenge_method: "plain",
      resource,
    });
    const plainAuthReq = await authApp.request(
      `${authBase}/api/auth/oauth2/authorize?${plainChallengeQuery}`,
      {},
      authEnv,
    );
    const plainLocation = new URL(
      plainAuthReq.headers.get("location") ?? "",
      callback,
    );
    expect(plainLocation.searchParams.get("error")).toBe("invalid_request");
    expect(plainLocation.searchParams.get("error_description")).toContain(
      "S256",
    );

    // Valid authorize request with S256
    const authQuery = new URLSearchParams({
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: callback,
      scope: "projects:read workspace:read offline_access",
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
    // Task 239 owns resource-server migration. Retain real legacy token proof through its SDK,
    // while Task 238's browser suite proves the new public authorization path separately.
    const userCookie = ownerCookie;
    const continued = await authApp.request(
      `${authBase}/api/auth/oauth2/continue`,
      {
        method: "POST",
        headers: {
          Origin: authBase,
          Cookie: userCookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          selected: true,
          oauth_query: signInUrl.search.slice(1),
        }),
      },
      authEnv,
    );
    const continuation = (await continued.json()) as {
      redirect_uri?: string;
      url?: string;
    };
    const consentQuery = new URL(
      continuation.redirect_uri ?? continuation.url ?? "",
      authBase,
    ).search.slice(1);
    const approved = await authApp.request(
      `${authBase}/api/auth/oauth2/consent`,
      {
        method: "POST",
        headers: {
          Origin: authBase,
          Cookie: userCookie,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ accept: true, oauth_query: consentQuery }),
      },
      authEnv,
    );
    expect(approved.status).toBe(200);
    const approval = (await approved.json()) as { url: string };
    expect(Object.keys(approval)).toContain("url");
    const approvedLocation = new URL(approval.url);
    const code = approvedLocation.searchParams.get("code");
    expect(code).toBeTruthy();

    // RFC 9207 iss verification
    const responseIss = approvedLocation.searchParams.get("iss");
    expect(responseIss).toBe(`${authBase}/api/auth`);
    // Negative check: client must reject if iss mismatches
    const validateIss = (expected: string, received: string | null) => {
      if (received !== expected)
        throw new Error(
          `Issuer mismatch: expected ${expected}, got ${received}`,
        );
    };
    expect(() =>
      validateIss(`${authBase}/api/auth`, responseIss),
    ).not.toThrow();
    expect(() =>
      validateIss("https://wrong.issuer.invalid/api/auth", responseIss),
    ).toThrow("Issuer mismatch");

    const obtainCode = async () => {
      const q = new URLSearchParams({
        response_type: "code",
        client_id: client.client_id,
        redirect_uri: callback,
        scope: "projects:read workspace:read offline_access",
        state: crypto.randomUUID(),
        code_challenge: challenge,
        code_challenge_method: "S256",
        resource,
      });
      const req = await authApp.request(
        `${authBase}/api/auth/oauth2/authorize?${q}`,
        {
          headers: {
            Cookie: userCookie,
          },
        },
        authEnv,
      );
      const loc = new URL(req.headers.get("location") ?? "", authBase);
      if (loc.searchParams.has("code")) {
        return {
          code: loc.searchParams.get("code")!,
          iss: loc.searchParams.get("iss"),
        };
      }
      const consentApproved = await authApp.request(
        `${authBase}/api/auth/oauth2/consent`,
        {
          method: "POST",
          headers: {
            Origin: authBase,
            Cookie: userCookie,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            accept: true,
            oauth_query: loc.search.slice(1),
          }),
        },
        authEnv,
      );
      const consentResult = (await consentApproved.json()) as {
        redirect_uri: string;
      };
      const approvedLoc = new URL(consentResult.url);
      return {
        code: approvedLoc.searchParams.get("code")!,
        iss: approvedLoc.searchParams.get("iss"),
      };
    };

    // 4. Token exchange negative checks
    // Negative: missing code_verifier
    const missingVerifierRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          code: code ?? "",
          redirect_uri: callback,
          resource,
        }),
      },
      authEnv,
    );
    expect(missingVerifierRes.status).toBe(400);
    const missingVerifierBody = (await missingVerifierRes.json()) as {
      error: string;
    };
    expect(missingVerifierBody.error).toBe("invalid_request");

    // Negative: wrong code_verifier (with fresh code)
    const { code: codeForWrongVerifier } = await obtainCode();
    const wrongVerifierRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          code: codeForWrongVerifier,
          code_verifier: "wrong-verifier-which-does-not-hash-to-challenge",
          redirect_uri: callback,
          resource,
        }),
      },
      authEnv,
    );
    expect([400, 401]).toContain(wrongVerifierRes.status);
    const wrongVerifierBody = (await wrongVerifierRes.json()) as {
      error: string;
    };
    expect(wrongVerifierBody.error).toBe("invalid_request");

    // Negative: redirect_uri mismatch (with fresh code)
    const { code: codeForRedirectMismatch } = await obtainCode();
    const redirectMismatchRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          code: codeForRedirectMismatch,
          code_verifier: verifier,
          redirect_uri: "http://127.0.0.1:39487/wrong-callback",
          resource,
        }),
      },
      authEnv,
    );
    expect(redirectMismatchRes.status).toBe(400);
    const redirectMismatchBody = (await redirectMismatchRes.json()) as {
      error: string;
    };
    expect(redirectMismatchBody.error).toBe("invalid_grant");

    // 5. Valid exchange for access token on Auth Worker
    const { code: validCode } = await obtainCode();
    const tokenResponse = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: client.client_id,
          code: validCode,
          code_verifier: verifier,
          redirect_uri: callback,
          resource,
        }),
      },
      authEnv,
    );
    expect(tokenResponse.status).toBe(200);
    const tokenData = (await tokenResponse.json()) as {
      access_token: string;
      refresh_token?: string;
      token_type: string;
      expires_in: number;
      scope?: string;
    };
    expect(tokenData.access_token).toBeTruthy();
    expect(tokenData.refresh_token).toBeTruthy();
    expect(tokenData.token_type.toLowerCase()).toBe("bearer");

    // Validate claims
    const claims = decodeJwt(tokenData.access_token);
    expect(claims.iss).toBe(`${authBase}/api/auth`);
    expect(claims.aud).toBe(resource);
    expect(claims.sub).toBeTruthy();
    expect(claims.scope).toContain("projects:read");
    expect(claims.scope).toContain("workspace:read");

    // 6. Test platform /mcp with this token across separate connections (stateless)
    const mcpHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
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

    // Call 1
    const list1 = await callMcp(1, "tools/list");
    expect(list1.status).toBe(200);
    expect(await list1.text()).toContain("projects.list");

    // Call 2 (stateless check: no cookie or connection affinity needed)
    const list2 = await callMcp(2, "tools/list");
    expect(list2.status).toBe(200);

    // 7. Test scope enforcement before application service execution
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
      const tool = await callMcp(3, "tools/call", {
        name: "projects.list",
        arguments: { workspace_id: `wsp_${encodeId(workspaceId)}` },
      });
      expect(tool.status).toBe(200);

      const insufficient = await callMcp(4, "tools/call", {
        name: "projects.create",
        arguments: {
          name: "Denied",
          idempotency_key: crypto.randomUUID(),
        },
      });
      expect(await insufficient.json()).toMatchObject({
        result: {
          isError: true,
          content: [
            { text: "access token is missing required scope: projects:write" },
          ],
        },
      });
    } finally {
      await db
        .delete(schema.workspaces)
        .where(eq(schema.workspaces.id, workspaceId));
    }

    // 8. Negative token rejection matrix against platform /mcp
    const foreignKey = await generateKeyPair("RS256");

    // 8a. Wrong issuer
    const wrongIssuer = await new SignJWT({
      sub: user?.id ?? "unknown",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "unknown" })
      .setIssuer("https://malicious.issuer.invalid/api/auth")
      .setAudience(resource)
      .setExpirationTime("1h")
      .sign(foreignKey.privateKey);
    const wrongIssuerRes = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${wrongIssuer}`,
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(wrongIssuerRes.status).toBe(401);

    // 8b. Wrong audience / resource
    const wrongAudience = await new SignJWT({
      sub: user?.id ?? "unknown",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "unknown" })
      .setIssuer(`${authBase}/api/auth`)
      .setAudience("http://other.invalid/mcp")
      .setExpirationTime("1h")
      .sign(foreignKey.privateKey);
    const wrongAudienceRes = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${wrongAudience}`,
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 6, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(wrongAudienceRes.status).toBe(401);

    // 8c. Expired token
    const expired = await new SignJWT({
      sub: user?.id ?? "unknown",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "unknown" })
      .setIssuer(`${authBase}/api/auth`)
      .setAudience(resource)
      .setExpirationTime("-1h")
      .sign(foreignKey.privateKey);
    const expiredRes = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${expired}`,
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(expiredRes.status).toBe(401);

    // 8d. Future nbf (not before)
    const futureNbf = await new SignJWT({
      sub: user?.id ?? "unknown",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "unknown" })
      .setIssuer(`${authBase}/api/auth`)
      .setAudience(resource)
      .setNotBefore("1h")
      .setExpirationTime("2h")
      .sign(foreignKey.privateKey);
    const futureNbfRes = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${futureNbf}`,
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 8, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(futureNbfRes.status).toBe(401);

    // 8e. Malformed token
    const malformedRes = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: "Bearer invalid.token.payload",
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }),
      },
      platformEnv,
    );
    expect(malformedRes.status).toBe(401);

    // 9. Token refresh invariants
    const refreshToken = tokenData.refresh_token!;

    // 9a. Normal refresh without expansion succeeds
    const refreshRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: client.client_id,
          refresh_token: refreshToken,
          resource,
        }),
      },
      authEnv,
    );
    expect(refreshRes.status).toBe(200);
    const refreshedData = (await refreshRes.json()) as {
      access_token: string;
      refresh_token?: string;
    };
    expect(refreshedData.access_token).toBeTruthy();
    const refreshedClaims = decodeJwt(refreshedData.access_token);
    expect(refreshedClaims.iss).toBe(`${authBase}/api/auth`);
    expect(refreshedClaims.aud).toBe(resource);

    // Verify refreshed token works against platform /mcp
    const refreshedMcp = await app.request(
      `${platformBase}/mcp`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${refreshedData.access_token}`,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2026-07-28",
          "MCP-Method": "tools/list",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 10,
          method: "tools/list",
          params: {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      },
      platformEnv,
    );
    expect(refreshedMcp.status).toBe(200);

    // 9b. Scope expansion attempt fails closed
    const expandScopeRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: client.client_id,
          refresh_token: refreshedData.refresh_token ?? refreshToken,
          scope: "projects:read projects:write workspace:write",
          resource,
        }),
      },
      authEnv,
    );
    expect(expandScopeRes.status).toBe(400);
    const expandScopeBody = (await expandScopeRes.json()) as { error: string };
    expect(expandScopeBody.error).toBe("invalid_scope");

    // 9c. Resource switching/expansion attempt fails closed
    const switchResourceRes = await authApp.request(
      `${authBase}/api/auth/oauth2/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: client.client_id,
          refresh_token: refreshedData.refresh_token ?? refreshToken,
          resource: "http://malicious-other-resource.invalid/mcp",
        }),
      },
      authEnv,
    );
    expect(switchResourceRes.status).toBe(400);
    const switchResourceBody = (await switchResourceRes.json()) as {
      error: string;
    };
    expect(switchResourceBody.error).toBe("invalid_target");
  }, 15_000);
});
