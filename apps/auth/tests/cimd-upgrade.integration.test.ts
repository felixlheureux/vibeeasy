import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { cimd } from "@better-auth/cimd";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { newUuidV7 } from "@vibeeasy/contracts";
import { createDb, schema } from "@vibeeasy/db";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, inject, it } from "vitest";
import { authOptions } from "../src/options.js";
import chatgptMetadata from "./fixtures/chatgpt-client.json";

const base = "http://localhost:8788";
const db = createDb({
  HYPERDRIVE: { connectionString: inject("databaseUrl") },
});
const clientId = `https://cimd-${newUuidV7()}.example.com/oauth/client.json`;
const jwksUri = new URL("jwks.json", clientId).href;
const jti = newUuidV7();
const assertionId = createHash("sha256")
  .update(`private_key_jwt:${clientId}:${jti}`)
  .digest()
  .subarray(0, 24)
  .toString("base64url");

describe("Pinned Better Auth CIMD client and JWKS ownership", () => {
  afterAll(async () => {
    try {
      await db
        .delete(schema.oauthClientAssertion)
        .where(eq(schema.oauthClientAssertion.id, assertionId));
      await db
        .delete(schema.oauthClient)
        .where(eq(schema.oauthClient.clientId, clientId));
    } finally {
      await db.$client.end();
    }
  });

  it("persists the singular method and verifies an assertion through the discovery transport", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const jwk = {
      ...publicKey.export({ format: "jwk" }),
      kid: "synthetic-key",
      alg: "RS256",
      use: "sig",
    };
    const calls: string[] = [];
    let rejectJwks = true;
    const options = authOptions(base, "http://localhost:8787/mcp");
    const auth = betterAuth({
      ...options,
      secret: "test-secret-at-least-thirty-two-characters",
      database: drizzleAdapter(db, { provider: "pg", schema }),
      plugins: [
        ...options.plugins.filter((plugin) => plugin.id !== "cimd"),
        cimd({
          metadataProfile: "mcp-2026-07-28",
          // Only this owned network boundary is synthetic. SDK and DB are real.
          fetchClientMetadataResource: async (input, init) => {
            const url = String(input);
            calls.push(url);
            expect(init?.redirect).toBe("error");
            expect(init?.signal).toBeInstanceOf(AbortSignal);
            if (url === clientId)
              return Response.json({
                ...chatgptMetadata,
                client_id: clientId,
                client_uri: new URL("/", clientId).href,
                jwks_uri: jwksUri,
              });
            if (url !== jwksUri) throw new Error("Unexpected fixture request");
            if (rejectJwks) throw new Error("Synthetic transport rejection");
            return Response.json({ keys: [jwk] });
          },
        }),
      ],
    });
    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: chatgptMetadata.redirect_uris[0]!,
      response_type: "code",
      scope: "projects:read",
      code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
      code_challenge_method: "S256",
    });
    const authorization = await auth.handler(
      new Request(`${base}/api/auth/oauth2/authorize?${query}`),
    );
    expect(authorization.status).toBe(302);
    const [client] = await db
      .select()
      .from(schema.oauthClient)
      .where(eq(schema.oauthClient.clientId, clientId));
    expect(client).toMatchObject({
      tokenEndpointAuthMethod: "private_key_jwt",
      clientDiscoveryId: "cimd",
      jwksUri,
    });
    expect(client?.clientSecret).toBeNull();
    const now = Math.floor(Date.now() / 1000);
    const encoded = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const unsigned = `${encoded({ alg: "RS256", kid: jwk.kid })}.${encoded({
      iss: clientId,
      sub: clientId,
      aud: `${base}/api/auth/oauth2/token`,
      iat: now,
      exp: now + 60,
      jti,
    })}`;
    const assertion = `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url")}`;
    const exchange = () =>
      auth.handler(
        new Request(`${base}/api/auth/oauth2/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: "synthetic-missing-refresh-token",
            client_id: clientId,
            client_assertion_type:
              "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
            client_assertion: assertion,
          }),
        }),
      );
    const rejected = await exchange();
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toMatchObject({ error: "invalid_client" });
    rejectJwks = false;
    const verified = await exchange();
    expect(verified.status).toBe(400);
    // Authentication succeeded; the deliberately nonexistent grant fails next.
    expect(await verified.json()).toMatchObject({ error: "invalid_grant" });
    expect(calls).toEqual([clientId, jwksUri, jwksUri]);
    const replay = await exchange();
    expect(replay.status).toBe(400);
    expect(await replay.json()).toMatchObject({ error: "invalid_client" });
  });
});
