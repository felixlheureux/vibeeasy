import { createHash } from "node:crypto";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createBetaAdmission, createDb, schema } from "@vibeeasy/db";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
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
    resource,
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

describe("Auth Worker OAuth flow with PostgreSQL", () => {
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
    await db.$client.end();
  });

  it("serves OAuth authorization-server discovery and JWKS", async () => {
    const discovery = await request(
      "/.well-known/oauth-authorization-server/api/auth",
    );
    expect(discovery.status).toBe(200);
    expect(await discovery.json()).toMatchObject({
      issuer: "http://localhost:8788/api/auth",
    });

    const rootDiscovery = await request(
      "/.well-known/oauth-authorization-server",
    );
    expect(rootDiscovery.status).toBe(200);
    expect(await rootDiscovery.json()).toMatchObject({
      issuer: "http://localhost:8788/api/auth",
    });

    const protectedResource = await request(
      "/.well-known/oauth-protected-resource",
    );
    expect(protectedResource.status).toBe(404);

    const jwks = await request("/api/auth/jwks");
    expect(jwks.status).toBe(200);
    expect(await jwks.json()).toHaveProperty("keys");
  });

  it("continues sign-in, denies or approves consent, and issues an access token", async () => {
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
        scope: "projects:read workspace:read",
      }),
    });
    expect(clientResponse.status, await clientResponse.clone().text()).toBe(
      201,
    );
    const client = (await clientResponse.json()) as { client_id: string };
    expect(client.client_id).toBeTruthy();

    const first = await authorize(client.client_id, "projects:read");
    expect(first.response.status).toBe(302);
    const signInUrl = new URL(
      first.response.headers.get("location") ?? "",
      base,
    );
    expect(signInUrl.pathname).toBe("/sign-in");
    const signIn = await request(signInUrl.pathname + signInUrl.search);
    expect(await signIn.text()).toContain("Sign in to VibeEasy");
    const signedQuery = signInUrl.search.slice(1);
    const tamperedPresentation = new URLSearchParams(signedQuery);
    tamperedPresentation.set("scope", "projects:write");
    const invalidPage = await request(`/sign-up?${tamperedPresentation}`);
    expect(invalidPage.status).toBe(400);
    expect(await invalidPage.text()).not.toContain('name="password"');
    // Use the actual SDK-signed envelope unchanged; advance only Date, not I/O timers.
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime((Number(new URLSearchParams(signedQuery).get("exp")) + 1) * 1000);
      const expired = await request(`/sign-up?${signedQuery}`);
      expect(expired.status).toBe(400);
      expect(await expired.text()).not.toContain('name="password"');
    } finally { vi.useRealTimers(); }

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
    expect(html).toContain("projects:read");

    const tamperedQuery = new URLSearchParams(consentUrl.search);
    tamperedQuery.set(
      "redirect_uri",
      "https://attacker.example.invalid/callback",
    );
    const tampered = await submit(
      "/consent",
      {
        oauth_query: tamperedQuery.toString(),
        decision: "approve",
      },
      cookie,
    );
    expect(tampered.status).toBe(400);
    expect(tampered.headers.get("Location")).toBeNull();
    expect(await tampered.text()).not.toContain('http-equiv="refresh"');

    const denied = await submit(
      "/consent",
      { oauth_query: consentUrl.search.slice(1), decision: "deny" },
      cookie,
    );
    expect(denied.status).toBe(200);
    expect(await denied.clone().text()).toContain('http-equiv="refresh"');
    expect(
      new URL(denied.headers.get("location") ?? "").searchParams.get("error"),
    ).toBe("access_denied");

    const second = await authorize(client.client_id, "projects:read");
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
    expect(approved.status).toBe(200);
    expect(approved.headers.get("Content-Security-Policy")).toContain(
      "form-action 'self'",
    );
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
        resource,
      }),
    });
    expect(tokenResponse.status).toBe(200);
    const token = (await tokenResponse.json()) as { access_token: string };
    expect(typeof token.access_token).toBe("string");
    expect(token.access_token.split(".").length).toBe(3);
    const payload = JSON.parse(
      atob(token.access_token.split(".")[1] ?? ""),
    ) as Record<string, unknown>;
    expect(payload).toHaveProperty("sub");
    expect(payload.aud).toBe(resource);
  });
});
