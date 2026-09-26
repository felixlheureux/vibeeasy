import { agentScopes } from "@vibeeasy/contracts";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it, vi } from "vitest";
import app from "../index.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(),
}));
vi.mock("@vibeeasy/db", () => ({
  createDb: () => ({ $client: { end: async () => {} } }),
}));

describe("MCP resource server and Task 46 separation contracts", () => {
  const authBase = "https://auth.vibeeasy.dev";
  const platformBase = "https://api.vibeeasy.dev";
  const resource = `${platformBase}/mcp`;
  const issuer = `${authBase}/api/auth`;
  const jwksUrl = `${authBase}/api/auth/jwks`;

  it("serves RFC 9728 protected-resource metadata referencing the auth worker via GET and HEAD", async () => {
    const env = {
      MCP_RESOURCE_URL: resource,
      AUTH_ISSUER_URL: issuer,
      BETTER_AUTH_URL: authBase,
    } as never;

    for (const path of [
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
    ]) {
      const getRes = await app.request(path, { method: "GET" }, env);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("Cache-Control")).toContain("public");
      const body = await getRes.json();
      expect(body).toEqual({
        resource,
        authorization_servers: [issuer],
        bearer_methods_supported: ["header"],
        scopes_supported: [...agentScopes],
      });

      const headRes = await app.request(path, { method: "HEAD" }, env);
      expect(headRes.status).toBe(200);
      expect(headRes.headers.get("Content-Type")).toBe("application/json");
      expect(headRes.headers.get("Cache-Control")).toContain("public");
    }
  });

  it("challenges unauthenticated MCP requests with RFC 9728 resource_metadata", async () => {
    const env = {
      MCP_RESOURCE_URL: resource,
      AUTH_ISSUER_URL: issuer,
      BETTER_AUTH_URL: authBase,
    } as never;

    const res = await app.request(
      "/mcp",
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
      env,
    );
    expect(res.status).toBe(401);
    const authHeader = res.headers.get("WWW-Authenticate");
    expect(authHeader).toBeTruthy();
    expect(authHeader).toContain("Bearer");
    expect(authHeader).toContain(
      `resource_metadata="${resource.replace(/\/mcp$/, "")}/.well-known/oauth-protected-resource/mcp"`,
    );
  });

  it("does not expose auth authorization server, JWKS, or sign-in/consent routes", async () => {
    const env = {
      MCP_RESOURCE_URL: resource,
      AUTH_ISSUER_URL: issuer,
    } as never;

    const routes = [
      { path: "/api/auth/jwks", method: "GET" },
      { path: "/api/auth/token", method: "POST" },
      { path: "/api/auth/sign-in/email", method: "POST" },
      { path: "/sign-in", method: "GET" },
      { path: "/consent", method: "GET" },
      { path: "/.well-known/oauth-authorization-server", method: "GET" },
      { path: "/.well-known/openid-configuration", method: "GET" },
    ];

    for (const r of routes) {
      const res = await app.request(r.path, { method: r.method }, env);
      expect(res.status, `Expected 404 for ${r.method} ${r.path}`).toBe(404);
    }
  });

  it("rejects tokens with wrong issuer, wrong audience, or invalid signatures", async () => {
    const keyPair = await generateKeyPair("RS256");
    const publicJwk = await exportJWK(keyPair.publicKey);
    publicJwk.kid = "test-key-id";
    publicJwk.alg = "RS256";
    publicJwk.use = "sig";

    const jwksResponse = {
      keys: [publicJwk],
    };

    const env = {
      MCP_RESOURCE_URL: resource,
      AUTH_ISSUER_URL: issuer,
      AUTH_JWKS_URL: jwksUrl,
      BETTER_AUTH_URL: authBase,
      AUTH: {
        fetch: async (req: Request | string | URL, init?: RequestInit) => {
          const urlStr =
            typeof req === "string"
              ? req
              : req instanceof URL
                ? req.toString()
                : (req as Request).url;
          if (urlStr === jwksUrl) {
            return new Response(JSON.stringify(jwksResponse), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          return new Response("Not found", { status: 404 });
        },
      },
    } as never;

    // Helper to send request to /mcp with bearer token
    async function sendMcp(token: string) {
      return app.request(
        "/mcp",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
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
        env,
      );
    }

    // 1. Wrong issuer
    const wrongIssuerToken = await new SignJWT({
      sub: "user-1",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-id" })
      .setIssuer("https://malicious.issuer.invalid/api/auth")
      .setAudience(resource)
      .setExpirationTime("1h")
      .sign(keyPair.privateKey);

    const wrongIssuerRes = await sendMcp(wrongIssuerToken);
    expect(wrongIssuerRes.status).toBe(401);

    // 2. Wrong audience
    const wrongAudienceToken = await new SignJWT({
      sub: "user-1",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-id" })
      .setIssuer(issuer)
      .setAudience("https://other-service.invalid/mcp")
      .setExpirationTime("1h")
      .sign(keyPair.privateKey);

    const wrongAudienceRes = await sendMcp(wrongAudienceToken);
    expect(wrongAudienceRes.status).toBe(401);

    // 3. Expired token
    const expiredToken = await new SignJWT({
      sub: "user-1",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-id" })
      .setIssuer(issuer)
      .setAudience(resource)
      .setExpirationTime("-1h")
      .sign(keyPair.privateKey);

    const expiredRes = await sendMcp(expiredToken);
    expect(expiredRes.status).toBe(401);

    // 4. Token signed with wrong key
    const differentKeyPair = await generateKeyPair("RS256");
    const badKeyToken = await new SignJWT({
      sub: "user-1",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-id" })
      .setIssuer(issuer)
      .setAudience(resource)
      .setExpirationTime("1h")
      .sign(differentKeyPair.privateKey);

    const badKeyRes = await sendMcp(badKeyToken);
    expect(badKeyRes.status).toBe(401);

    // 5. Token with future nbf (not before)
    const futureNbfToken = await new SignJWT({
      sub: "user-1",
      scope: "projects:read",
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-id" })
      .setIssuer(issuer)
      .setAudience(resource)
      .setNotBefore("1h")
      .setExpirationTime("2h")
      .sign(keyPair.privateKey);

    const futureNbfRes = await sendMcp(futureNbfToken);
    expect(futureNbfRes.status).toBe(401);

    // 6. Unknown authorization scheme
    const unknownSchemeRes = await app.request(
      "/mcp",
      {
        method: "POST",
        headers: {
          Authorization: "Basic dXNlcjpwYXNz",
          "Content-Type": "application/json",
          "MCP-Protocol-Version": "2026-07-28",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/list",
        }),
      },
      env,
    );
    expect(unknownSchemeRes.status).toBe(401);
  });
});
