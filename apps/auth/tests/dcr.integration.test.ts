import { createHash } from "node:crypto";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createBetaAdmission, createDb, schema } from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { createAuth } from "../src/auth.js";
import app from "../src/index.js";

const base = "http://localhost:8788";
const resource = "http://localhost:8787/mcp";
const env = {
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
  BETTER_AUTH_URL: base,
  BETTER_AUTH_SECRET: "test-secret-at-least-thirty-two-characters",
  MCP_RESOURCE_URL: resource,
} as never;
const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const email = `dcr-user-${newUuidV7()}@example.invalid`;
const password = "a-long-test-password";
const callback = "http://127.0.0.1:39487/callback";

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${base}${path}`, init, env);
}

function sessionCookie(response: Response): string {
  return response.headers.get("set-cookie")?.split(";")[0] ?? "";
}

describe("Better Auth DCR Compatibility (apps/auth)", () => {
  beforeAll(async () => {
    await createBetaAdmission(db, { email });
  });

  afterAll(async () => {
    const [u] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email))
      .limit(1);

    if (u) {
      const members = await db
        .select({ workspaceId: schema.workspaceMembers.workspaceId })
        .from(schema.workspaceMembers)
        .where(inArray(schema.workspaceMembers.userId, [u.id]));

      const workspaceIds = members.map((m) => m.workspaceId);
      if (workspaceIds.length > 0) {
        await db
          .delete(schema.workspaces)
          .where(inArray(schema.workspaces.id, workspaceIds));
      }
    }

    await db
      .delete(schema.betaAdmissions)
      .where(eq(schema.betaAdmissions.email, email));
    await db.delete(schema.user).where(eq(schema.user.email, email));
    await db.delete(schema.rateLimit);
    await db.$client.end();
  });

  it("advertises registration_endpoint in authorization-server discovery as compatibility path", async () => {
    const discovery = await request(
      "/.well-known/oauth-authorization-server/api/auth",
    );
    expect(discovery.status).toBe(200);
    const body = (await discovery.json()) as Record<string, unknown>;
    expect(body.issuer).toBe(`${base}/api/auth`);
    expect(body.registration_endpoint).toBe(`${base}/api/auth/oauth2/register`);
    expect(body.code_challenge_methods_supported).toContain("S256");
    expect(body.token_endpoint_auth_methods_supported).toEqual(
      expect.arrayContaining(["none", "client_secret_post"]),
    );

    const rootDiscovery = await request(
      "/.well-known/oauth-authorization-server",
    );
    expect(rootDiscovery.status).toBe(200);
    const rootBody = (await rootDiscovery.json()) as Record<string, unknown>;
    expect(rootBody.registration_endpoint).toBe(
      `${base}/api/auth/oauth2/register`,
    );
  });

  it("accepts valid narrow public client registration and persists PKCE-bound client without client_secret", async () => {
    const regRes = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Legacy CLI Client",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
        response_types: ["code"],
        scope: "projects:read workspace:read",
      }),
    });
    expect(regRes.status).toBe(201);
    const client = (await regRes.json()) as {
      client_id: string;
      client_secret?: string;
      token_endpoint_auth_method: string;
      redirect_uris: string[];
    };

    expect(client.client_id).toBeTruthy();
    expect(client.client_secret).toBeUndefined();
    expect(client.token_endpoint_auth_method).toBe("none");
    expect(client.redirect_uris).toEqual([callback]);

    // Verify row in database: require_pkce defaults to true (null in db means default true, not false), client_secret must be null, user_id null
    const [clientRow] = await db
      .select()
      .from(schema.oauthClient)
      .where(eq(schema.oauthClient.clientId, client.client_id))
      .limit(1);
    expect(clientRow).toBeTruthy();
    if (!clientRow) {
      throw new Error("Expected clientRow to exist in database");
    }
    expect(clientRow.requirePKCE).not.toBe(false);
    expect(clientRow.clientSecret).toBeNull();
    expect(clientRow.userId).toBeNull();
    expect(clientRow.tokenEndpointAuthMethod).toBe("none");

    // Also verify root forwarder works identically
    const rootRegRes = await request("/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Root Forwarded CLI Client",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
      }),
    });
    expect(rootRegRes.status).toBe(201);
    const rootClient = (await rootRegRes.json()) as { client_id: string };
    expect(rootClient.client_id).toBeTruthy();
  });

  it("accepts the observed Gemini hosted-client registration profile without granting user access", async () => {
    const res = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Hosted MCP Client",
        redirect_uris: ["https://gemini.google.com/test-callback"],
        token_endpoint_auth_method: "client_secret_post",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    });
    expect(res.status).toBe(201);
    const client = (await res.json()) as {
      client_id: string;
      client_secret: string;
      token_endpoint_auth_method: string;
    };
    expect(client.client_secret).toBeTruthy();
    expect(client.token_endpoint_auth_method).toBe("client_secret_post");
    const [row] = await db
      .select()
      .from(schema.oauthClient)
      .where(eq(schema.oauthClient.clientId, client.client_id));
    expect(row?.clientSecret).toBeTruthy();
    expect(row?.clientSecret).not.toBe(client.client_secret);
    expect(row?.requirePKCE).not.toBe(false);
    expect(row?.skipConsent).not.toBe(true);
    expect(row?.userId).toBeNull();
    expect(row?.clientCredentialsScopes).toEqual([]);
  });

  it("rejects unsupported unauthenticated client registration profiles", async () => {
    // 1. Explicit confidential auth method
    const basicRes = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Confidential Attempt",
        redirect_uris: [callback],
        token_endpoint_auth_method: "client_secret_basic",
      }),
    });
    expect(basicRes.status).toBe(400);
    const basicBody = (await basicRes.json()) as { error: string };
    expect(basicBody.error).toBe("invalid_client_metadata");

    // 2. Omitted auth method (which in RFC 7591 defaults to client_secret_basic)
    const omittedRes = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Default Confidential Attempt",
        redirect_uris: [callback],
      }),
    });
    expect(omittedRes.status).toBe(400);
    const omittedBody = (await omittedRes.json()) as { error: string };
    expect(omittedBody.error).toBe("invalid_client_metadata");

    // 3. Client credentials grant type
    const credsRes = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Client Credentials Attempt",
        redirect_uris: [callback],
        token_endpoint_auth_method: "client_secret_post",
        grant_types: ["client_credentials"],
      }),
    });
    expect(credsRes.status).toBe(400);
    const credsBody = (await credsRes.json()) as { error: string };
    expect(credsBody.error).toBe("invalid_client_metadata");
  });

  it("does not broaden public registration policy for credential-shaped headers on either alias", async () => {
    for (const path of ["/oauth2/register", "/api/auth/oauth2/register"]) {
      const forgedHeaders: Record<string, string>[] = [
        { Cookie: "better-auth.session_token=forged" },
        { Authorization: "Bearer forged" },
      ];
      for (const forged of forgedHeaders) {
        for (const method of [undefined, "client_secret_basic"]) {
          const response = await request(path, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...forged },
            body: JSON.stringify({
              redirect_uris: [callback],
              token_endpoint_auth_method: method,
            }),
          });
          expect(response.status).toBe(400);
          expect(await response.json()).toMatchObject({
            error: "invalid_client_metadata",
          });
        }
        for (const restricted of [
          { skip_consent: true },
          { require_pkce: false },
          { grant_types: ["client_credentials"] },
          { scope: "admin:root_access" },
          { resources: ["https://attacker.example.invalid/mcp"] },
        ]) {
          const response = await request(path, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...forged },
            body: JSON.stringify({
              redirect_uris: [callback],
              token_endpoint_auth_method: "client_secret_post",
              ...restricted,
            }),
          });
          // Depending on metadata, SDK validation precedes or follows initial-token authentication.
          expect([400, 401]).toContain(response.status);
        }
      }
    }
  });

  it("rejects unsafe redirect URIs and malformed metadata", async () => {
    // 1. Non-loopback HTTP
    const nonLoopback = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Insecure HTTP",
        redirect_uris: ["http://evil.example.com/cb"],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(nonLoopback.status).toBe(400);
    expect((await nonLoopback.json()) as { error: string }).toMatchObject({
      error: "invalid_redirect_uri",
    });

    // 2. URI with fragment
    const fragment = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Fragment URI",
        redirect_uris: ["http://127.0.0.1:39487/cb#token"],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(fragment.status).toBe(400);
    expect((await fragment.json()) as { error: string }).toMatchObject({
      error: "invalid_redirect_uri",
    });

    // 3. URI with embedded credentials
    const credentials = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Credentials URI",
        redirect_uris: ["http://user:pass@127.0.0.1:39487/cb"],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(credentials.status).toBe(400);
    expect((await credentials.json()) as { error: string }).toMatchObject({
      error: "invalid_redirect_uri",
    });

    // 4. Forbidden scheme
    const forbiddenScheme = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "JS Scheme URI",
        redirect_uris: ["javascript:alert(1)"],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(forbiddenScheme.status).toBe(400);
    expect((await forbiddenScheme.json()) as { error: string }).toMatchObject({
      error: "invalid_redirect_uri",
    });

    // 5. Empty redirect_uris
    const emptyRedirects = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Empty Redirects",
        redirect_uris: [],
        token_endpoint_auth_method: "none",
      }),
    });
    expect(emptyRedirects.status).toBe(400);
  });

  it("rejects restricted fields and unauthorized scopes/resources", async () => {
    // 1. Attempting skip_consent
    const skipConsent = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Skip Consent Attempt",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        skip_consent: true,
      }),
    });
    expect(skipConsent.status).toBe(400);
    expect((await skipConsent.json()) as { error: string }).toMatchObject({
      error: "invalid_client_metadata",
    });

    // 2. Unauthorized scope
    const unapprovedScope = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Superadmin Scope Attempt",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        scope: "projects:read admin:root_access",
      }),
    });
    expect(unapprovedScope.status).toBe(400);
    expect((await unapprovedScope.json()) as { error: string }).toMatchObject({
      error: "invalid_scope",
    });

    // 3. Unauthorized resource
    const unapprovedResource = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Evil Resource Attempt",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        resources: ["https://attacker.example.com/api"],
      }),
    });
    expect(unapprovedResource.status).toBe(400);
    expect(
      (await unapprovedResource.json()) as { error: string },
    ).toMatchObject({
      error: "invalid_target",
    });
  });

  it("proves a dynamically registered public client completes the full OAuth code flow with PKCE", async () => {
    // 1. Sign up a user
    const signup = await request("/api/auth/sign-up/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base },
      body: JSON.stringify({ name: "DCR User", email, password }),
    });
    expect(signup.status).toBe(200);
    const userCookie = sessionCookie(signup);

    // Public registration's policy is uniform even with a verified session.
    const authenticatedRegistration = await request("/oauth2/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: userCookie,
        Origin: base,
      },
      body: JSON.stringify({
        redirect_uris: [callback],
        token_endpoint_auth_method: "client_secret_basic",
      }),
    });
    expect(authenticatedRegistration.status).toBe(400);
    // The distinct SDK-managed creation endpoint retains authenticated capabilities.
    const managed = await request("/api/auth/oauth2/create-client", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: userCookie,
        Origin: base,
      },
      body: JSON.stringify({
        client_name: "Owned managed client",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "client_secret_basic",
      }),
    });
    expect(managed.status).toBe(201);

    // 2. Dynamically register public client
    const regRes = await request("/api/auth/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Interactive DCR Client",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
        response_types: ["code"],
        scope: "projects:read workspace:read",
      }),
    });
    expect(regRes.status).toBe(201);
    const { client_id } = (await regRes.json()) as { client_id: string };

    // 3. Authorize with PKCE
    const verifier = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll(
      "-",
      "",
    );
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authQuery = new URLSearchParams({
      response_type: "code",
      client_id,
      redirect_uri: callback,
      scope: "projects:read workspace:read",
      state: "dcr-oauth-state-123",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource,
    });

    const authRes = await request(`/api/auth/oauth2/authorize?${authQuery}`);
    expect(authRes.status).toBe(302);
    const signInUrl = new URL(authRes.headers.get("location") ?? "", base);
    expect(signInUrl.pathname).toBe("/sign-in");

    // Submit sign in
    const signedIn = await request("/sign-in", {
      method: "POST",
      headers: {
        Origin: base,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        oauth_query: signInUrl.search.slice(1),
        email,
        password,
      }),
    });
    expect(signedIn.status).toBe(302);
    const freshCookie = sessionCookie(signedIn);
    expect(freshCookie).toContain("session_token");
    const consentUrl = new URL(signedIn.headers.get("location") ?? "", base);
    expect(consentUrl.pathname).toBe("/consent");

    // Approve consent
    const approved = await request("/consent", {
      method: "POST",
      headers: {
        Origin: base,
        Cookie: freshCookie,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        oauth_query: consentUrl.search.slice(1),
        decision: "approve",
      }),
    });
    expect(approved.status).toBe(200);
    const redirectUrl = new URL(approved.headers.get("location")!);
    const code = redirectUrl.searchParams.get("code")!;
    expect(code).toBeTruthy();

    // 4. Exchange code without verifier -> must fail because PKCE is required
    const tokenNoVerifier = await request("/api/auth/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id,
        code,
        redirect_uri: callback,
      }),
    });
    expect(tokenNoVerifier.status).toBe(400);

    // 5. Exchange code with valid PKCE verifier (and no client secret!)
    const tokenRes = await request("/api/auth/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id,
        code,
        redirect_uri: callback,
        code_verifier: verifier,
        resource,
      }),
    });
    expect(tokenRes.status).toBe(200);
    const tokenData = (await tokenRes.json()) as {
      access_token: string;
      token_type: string;
      scope: string;
    };
    expect(tokenData.access_token).toBeTruthy();
    expect(tokenData.token_type.toLowerCase()).toBe("bearer");
  });

  it("enforces PostgreSQL-backed rate limiting on /oauth2/register", async () => {
    const rateLimitedAuth = createAuth(env, db, undefined, {
      rateLimitEnabled: true,
    });

    const testIp = "198.51.100.42";
    const headers = {
      "Content-Type": "application/json",
      "cf-connecting-ip": testIp,
    };
    const regPayload = JSON.stringify({
      client_name: "Rate Limit Probe",
      redirect_uris: [callback],
      application_type: "native",
      token_endpoint_auth_method: "none",
    });

    // Clean previous rate limits
    await db.delete(schema.rateLimit);

    // Send 5 requests (the allowed max in a 60s window)
    for (let i = 0; i < 5; i++) {
      const res = await rateLimitedAuth.handler(
        new Request(`${base}/api/auth/oauth2/register`, {
          method: "POST",
          headers,
          body: regPayload,
        }),
      );
      expect(res.status).toBe(201);
    }

    // 6th request must be rate limited with status 429
    const limitedRes = await rateLimitedAuth.handler(
      new Request(`${base}/api/auth/oauth2/register`, {
        method: "POST",
        headers,
        body: regPayload,
      }),
    );
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("X-Retry-After")).toBeTruthy();

    // Verify rate limit row was persisted in PostgreSQL rate_limit table
    const rateLimitRows = await db.select().from(schema.rateLimit);
    expect(rateLimitRows.length).toBeGreaterThan(0);
    const matchingRow = rateLimitRows.find((r) => r.key.includes(testIp));
    expect(matchingRow).toBeTruthy();
    expect(matchingRow!.count).toBeGreaterThanOrEqual(5);

    // A request from a different IP should succeed
    const otherIpRes = await rateLimitedAuth.handler(
      new Request(`${base}/api/auth/oauth2/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "cf-connecting-ip": "198.51.100.99",
        },
        body: regPayload,
      }),
    );
    expect(otherIpRes.status).toBe(201);
  });
});
