import { createBetaAdmission, createDb, schema } from "@vibeeasy/db";
import { newUuidV7 } from "@vibeeasy/contracts";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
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
const email = `cimd-user-${newUuidV7()}@example.invalid`;
const callback = "http://127.0.0.1:39487/callback";

async function request(path: string, init: RequestInit = {}) {
  return app.request(`${base}${path}`, init, env);
}

describe("Better Auth CIMD Safe Transport & Fail-Closed Guardrails (apps/auth)", () => {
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

  it("advertises registration_endpoint as supported DCR fallback", async () => {
    const discovery = await request(
      "/.well-known/oauth-authorization-server/api/auth",
    );
    expect(discovery.status).toBe(200);
    const body = (await discovery.json()) as Record<string, unknown>;
    expect(body.issuer).toBe(`${base}/api/auth`);
    expect(body.registration_endpoint).toBe(`${base}/api/auth/oauth2/register`);
    expect(body.client_id_metadata_document_supported).toBe(true);
    expect(body.code_challenge_methods_supported).toEqual(["S256"]);
    expect(body.token_endpoint_auth_methods_supported).toContain(
      "private_key_jwt",
    );
  });

  it("fails closed on unknown HTTPS CIMD client and does not persist client", async () => {
    const unknownClientId = "https://client.example.com/oauth/client.json";
    const authUrl = `/api/auth/oauth2/authorize?client_id=${encodeURIComponent(
      unknownClientId,
    )}&response_type=code&redirect_uri=${encodeURIComponent(
      callback,
    )}&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`;

    const res = await request(authUrl);
    expect(res.status).toBe(400);

    const body = (await res.json()) as Record<string, unknown>;
    expect(body.error).toBe("invalid_client");

    // Ensure no client was created or persisted in the database
    const [persistedClient] = await db
      .select()
      .from(schema.oauthClient)
      .where(eq(schema.oauthClient.clientId, unknownClientId))
      .limit(1);
    expect(persistedClient).toBeUndefined();
  });

  it("fails closed on private/special-use IP client_id URLs before network transport", async () => {
    const privateTargets = [
      "https://127.0.0.1/metadata.json",
      "https://10.0.0.1/metadata.json",
      "https://192.168.1.1/metadata.json",
      "https://169.254.169.254/latest/meta-data/client.json",
      "https://[::1]/metadata.json",
    ];

    for (const target of privateTargets) {
      const authUrl = `/api/auth/oauth2/authorize?client_id=${encodeURIComponent(
        target,
      )}&response_type=code&redirect_uri=${encodeURIComponent(
        callback,
      )}&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`;

      const res = await request(authUrl);
      expect(res.status).toBe(400);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.error).toBe("invalid_client");
      expect(body.error_description).toContain(
        "must not target a private or reserved address",
      );
    }
  });

  it("fails closed on malformed client_id URLs (dot segments, fragments, credentials)", async () => {
    const invalidTargets = [
      {
        url: "https://example.com/a/../b/metadata.json",
        expected: "dot segments",
      },
      {
        url: "https://example.com/metadata.json#fragment",
        expected: "fragment",
      },
      {
        url: "https://user:pass@example.com/metadata.json",
        expected: "credentials",
      },
    ];

    for (const { url, expected } of invalidTargets) {
      const authUrl = `/api/auth/oauth2/authorize?client_id=${encodeURIComponent(
        url,
      )}&response_type=code&redirect_uri=${encodeURIComponent(
        callback,
      )}&code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM&code_challenge_method=S256`;

      const res = await request(authUrl);
      expect(res.status).toBe(400);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.error).toBe("invalid_client");
      expect(body.error_description).toContain(expected);
    }
  });

  it("does not leak secrets, credentials, or internal stack traces on failure", async () => {
    const res = await request(
      `/api/auth/oauth2/authorize?client_id=${encodeURIComponent(
        "https://client.example.com/oauth/client.json",
      )}&response_type=code&redirect_uri=${encodeURIComponent(callback)}`,
    );
    const text = await res.text();
    expect(text).not.toContain("BETTER_AUTH_SECRET");
    expect(text).not.toContain("test-secret-at-least");
    expect(text).not.toContain("HYPERDRIVE");
    expect(text).not.toContain("postgres://");
  });

  it("allows public DCR registration to succeed as backward-compatible fallback", async () => {
    const regRes = await request("/oauth2/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Fallback CLI Client",
        redirect_uris: [callback],
        application_type: "native",
        token_endpoint_auth_method: "none",
      }),
    });
    expect(regRes.status).toBe(201);
    const body = (await regRes.json()) as { client_id: string };
    expect(body.client_id).toBeTruthy();
  });
});
