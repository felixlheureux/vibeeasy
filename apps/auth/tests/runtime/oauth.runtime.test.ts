import {
  createExecutionContext,
  reset,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import {
  AuthorizationError,
  CimdFetchError,
} from "@cloudflare/workers-oauth-provider";
import { agentScopes } from "@vibeeasy/contracts";
import { afterEach, expect, it } from "vitest";
import {
  createOAuthAuthorizationServer,
  type OAuthBindings,
} from "../../src/oauth.js";

const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
const clientId = "https://chatgpt.com/oauth/client.json";
const verifier = "a".repeat(43);
const scope = [agentScopes[0], "offline_access"];

afterEach(reset);

async function protocol(
  path: string,
  init?: RequestInit,
  bindings: OAuthBindings = env,
) {
  const server = createOAuthAuthorizationServer(bindings);
  const ctx = createExecutionContext();
  try {
    return await server.fetch(
      new Request(new URL(path, bindings.BETTER_AUTH_URL), init),
      bindings,
      ctx,
    );
  } finally {
    await waitOnExecutionContext(ctx);
  }
}

function register(method: string, extra = {}) {
  return protocol("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "OAuth foundation test",
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: method,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      ...extra,
    }),
  });
}

async function authorization(id: string, pkce = true, method = "S256") {
  const url = new URL("/authorize", env.BETTER_AUTH_URL);
  url.search = new URLSearchParams({
    client_id: id,
    redirect_uri: redirectUri,
    response_type: "code",
    resource: env.MCP_RESOURCE_URL,
    scope: scope.join(" "),
  }).toString();
  if (pkce) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(verifier),
    );
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", method);
  }
  return createOAuthAuthorizationServer(env)
    .getOAuthApi(env)
    .parseAuthRequest(new Request(url));
}

async function exchange(id: string, secret?: string) {
  const request = await authorization(id);
  const api = createOAuthAuthorizationServer(env).getOAuthApi(env);
  const approved = await api.completeAuthorization({
    request,
    userId: "foundation-user",
    scope,
    metadata: {},
    props: { userId: "foundation-user" },
  });
  const code = new URL(approved.redirectTo).searchParams.get("code");
  if (!code) throw new Error("Provider did not issue an authorization code");
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: id,
    redirect_uri: redirectUri,
    code,
    code_verifier: verifier,
    resource: env.MCP_RESOURCE_URL,
  });
  if (secret) body.set("client_secret", secret);
  return protocol("/oauth/token", { method: "POST", body });
}

it("advertises the canonical issuer, resource, scope catalogue, CIMD, DCR and S256", async () => {
  const response = await protocol("/.well-known/oauth-authorization-server");
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    issuer: env.BETTER_AUTH_URL,
    authorization_endpoint: `${env.BETTER_AUTH_URL}/authorize`,
    token_endpoint: `${env.BETTER_AUTH_URL}/oauth/token`,
    registration_endpoint: `${env.BETTER_AUTH_URL}/oauth/register`,
    scopes_supported: [...agentScopes, "offline_access"],
    client_id_metadata_document_supported: true,
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: [
      "client_secret_basic",
      "client_secret_post",
      "none",
    ],
  });
  await expect(
    createOAuthAuthorizationServer(env).validateToken(
      "https://other.example.com/mcp",
      "invalid",
      env,
    ),
  ).rejects.toThrow();
});

it.each(["none", "client_secret_post"])(
  "persists %s DCR and exchanges a PKCE code using KV",
  async (method) => {
    const response = await register(method);
    expect(response.status).toBe(201);
    const client = await response.json<{
      client_id: string;
      client_secret?: string;
      token_endpoint_auth_method: string;
    }>();
    expect(client.token_endpoint_auth_method).toBe(method);
    if (method === "none") expect(client.client_secret).toBeUndefined();
    else expect(client.client_secret).toBeTruthy();
    const server = createOAuthAuthorizationServer(env);
    const stored = await server.getOAuthApi(env).lookupClient(client.client_id);
    expect(stored?.tokenEndpointAuthMethod).toBe(method);
    const result = await exchange(client.client_id, client.client_secret);
    expect(result.status).toBe(200);
    const token = await result.json<{
      access_token: string;
      refresh_token: string;
      expires_in: number;
      resource: string;
    }>();
    expect(token).toMatchObject({
      expires_in: 3600,
      resource: env.MCP_RESOURCE_URL,
    });
    expect(token.refresh_token).toBeTruthy();
    expect(
      await server.validateToken(env.MCP_RESOURCE_URL, token.access_token, env),
    ).toMatchObject({
      userId: "foundation-user",
      audience: env.MCP_RESOURCE_URL,
      scope,
    });
  },
);

it("negotiates ChatGPT CIMD to none and exchanges without fetching JWKS", async () => {
  const client = await createOAuthAuthorizationServer(env)
    .getOAuthApi(env)
    .lookupClient(clientId);
  expect(client?.tokenEndpointAuthMethod).toBe("none");
  const response = await exchange(clientId);
  expect(response.status).toBe(200);
  const token = await response.json<{ access_token: string }>();
  expect(
    await createOAuthAuthorizationServer(env).validateToken(
      env.MCP_RESOURCE_URL,
      token.access_token,
      env,
    ),
  ).toMatchObject({ userId: "foundation-user" });
});

it("requires PKCE and rejects plain for public clients", async () => {
  await expect(authorization(clientId, false)).rejects.toBeInstanceOf(
    AuthorizationError,
  );
  await expect(authorization(clientId, true, "plain")).rejects.toBeInstanceOf(
    AuthorizationError,
  );
});

it.each([
  { token_endpoint_auth_method: "private_key_jwt" },
  { token_endpoint_auth_method: "unknown" },
  { grant_types: ["client_credentials"] },
  { redirect_uris: ["javascript:alert(1)"] },
])(
  "rejects unsupported DCR metadata before storing clients: %j",
  async (metadata) => {
    const response = await register("none", metadata);
    expect(response.status).toBe(400);
    expect(await response.json()).toHaveProperty(
      "error",
      "invalid_client_metadata",
    );
    const clients = await createOAuthAuthorizationServer(env)
      .getOAuthApi(env)
      .listClients();
    expect(clients.items).toHaveLength(0);
  },
);

it.each(["unavailable", "invalid", "private-only"])(
  "fails closed on %s CIMD metadata",
  async (kind) => {
    const id = `https://metadata.example.com/${kind}.json`;
    await expect(
      createOAuthAuthorizationServer(env).getOAuthApi(env).lookupClient(id),
    ).rejects.toBeInstanceOf(CimdFetchError);
    const response = await protocol("/oauth/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: id,
        code: "invalid",
        redirect_uri: redirectUri,
        code_verifier: verifier,
      }),
    });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "invalid_client" });
  },
);

it("fails construction for missing KV and invalid issuer/resource", () => {
  // Deliberate malformed composition input: generated bindings require this value.
  // @ts-expect-error missing KV is a runtime configuration defect
  const missingKv: OAuthBindings = {
    BETTER_AUTH_URL: env.BETTER_AUTH_URL,
    MCP_RESOURCE_URL: env.MCP_RESOURCE_URL,
  };
  expect(() => createOAuthAuthorizationServer(missingKv)).toThrow("OAUTH_KV");
  for (const value of [
    "http://unsafe.example.com",
    "https://auth.example.com/#fragment",
    "invalid",
  ]) {
    expect(() =>
      createOAuthAuthorizationServer({ ...env, BETTER_AUTH_URL: value }),
    ).toThrow();
    expect(() =>
      createOAuthAuthorizationServer({ ...env, MCP_RESOURCE_URL: value }),
    ).toThrow();
  }
});

it("propagates an unavailable KV write without minting a successful registration", async () => {
  const bindings = {
    ...env,
    OAUTH_KV: new Proxy(env.OAUTH_KV, {
      get(target, property) {
        if (property === "put")
          return async () => {
            throw new Error("Injected KV outage");
          };
        const value = Reflect.get(target, property);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }),
  };
  await expect(
    protocol(
      "/oauth/register",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "Unavailable KV",
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: "none",
        }),
      },
      bindings,
    ),
  ).rejects.toThrow("Injected KV outage");
  expect(
    (await createOAuthAuthorizationServer(env).getOAuthApi(env).listClients())
      .items,
  ).toHaveLength(0);
});
