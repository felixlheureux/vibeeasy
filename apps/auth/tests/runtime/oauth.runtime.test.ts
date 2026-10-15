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
import { afterEach, expect, it, vi } from "vitest";
import {
  createOAuthAuthorizationServer,
  type OAuthBindings,
} from "../../src/oauth.js";
import { authDefectCapture } from "../../src/sentry.js";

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

it.each(["unavailable", "invalid", "private-only", "network", "unknown"])(
  "469 selects actual provider %s diagnostics without protocol payload",
  async (kind) => {
    const envelopes: unknown[] = [];
    const ctx = createExecutionContext();
    const capture = authDefectCapture(
      {
        SENTRY_AUTH_DSN:
          "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
      },
      ctx,
      () => ({
        send: async (envelope) => {
          envelopes.push(envelope);
          return { statusCode: 200 };
        },
        flush: async () => true,
      }),
    );
    const fetch = globalThis.fetch;
    const network =
      kind === "network"
        ? vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : String(input),
            );
            if (url.hostname === "metadata.example.com")
              throw new TypeError("Network connection lost.");
            return fetch(input, init);
          })
        : undefined;
    const id =
      kind === "unknown"
        ? "ordinary-unknown-client"
        : `https://metadata.example.com/${kind}.json?token=URL_CANARY`;
    try {
      const response = await createOAuthAuthorizationServer(env, capture).fetch(
        new Request(`${env.BETTER_AUTH_URL}/oauth/token`, {
          method: "POST",
          headers: { Cookie: "COOKIE_CANARY" },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            client_id: id,
            code: "CODE_CANARY",
            code_verifier: "VERIFIER_CANARY",
            redirect_uri: redirectUri,
          }),
        }),
        env,
        ctx,
      );
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "invalid_client" });
    } finally {
      network?.mockRestore();
      await waitOnExecutionContext(ctx);
    }
    if (kind === "unavailable" || kind === "network") {
      expect(envelopes).toHaveLength(1);
      const text = JSON.stringify(envelopes);
      expect(text).toContain("metadata_resolution_failed");
      expect(text).toContain("client-id-metadata-document");
      expect(text).toContain("auth.oauth.metadata");
      expect(text).toContain(
        kind === "unavailable"
          ? "Client metadata upstream returned HTTP 503"
          : "Client metadata network request failed",
      );
      expect(text).not.toMatch(
        /URL_CANARY|COOKIE_CANARY|CODE_CANARY|VERIFIER_CANARY|metadata.example.com/,
      );
    } else expect(envelopes).toHaveLength(0);
  },
);

it("469 isolates a rejecting hook from the provider invalid_client response", async () => {
  const ctx = createExecutionContext();
  try {
    const response = await createOAuthAuthorizationServer(env, () => {
      throw Error("capture refused");
    }).fetch(
      new Request(`${env.BETTER_AUTH_URL}/oauth/token`, {
        method: "POST",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: "https://metadata.example.com/unavailable.json",
          code: "invalid",
        }),
      }),
      env,
      ctx,
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "invalid_client" });
  } finally {
    await waitOnExecutionContext(ctx);
  }
});

const diagnosticBindings = env as unknown as {
  OAUTH_CONSUMER: Fetcher;
  OAUTH_DIAGNOSTICS: Fetcher;
};
it.each([
  "source",
  "transport",
  "quiet",
  "delivery",
  "metadata",
  "unconfigured",
])(
  "469 real enhanced RPC/provider/SDK proves %s accountability",
  async (mode) => {
    await diagnosticBindings.OAUTH_DIAGNOSTICS.fetch(
      "https://diagnostics.invalid/",
      { method: "DELETE" },
    );
    if (mode === "delivery")
      await diagnosticBindings.OAUTH_DIAGNOSTICS.fetch(
        "https://diagnostics.invalid/",
        { method: "POST" },
      );
    const response = await diagnosticBindings.OAUTH_CONSUMER.fetch(
      `https://consumer.invalid/${mode}`,
    );
    const result = await response.json<{
      status: number;
      body: string;
      records: Array<Record<string, unknown>>;
    }>();
    expect(result.status).toBe(
      mode === "quiet" || mode === "metadata" ? 401 : 503,
    );
    expect(result.body).not.toMatch(/opaque-token-canary|connection|refused/);
    if (mode === "quiet") {
      expect(result.records).toHaveLength(0);
      expect(
        await (
          await diagnosticBindings.OAUTH_DIAGNOSTICS.fetch(
            "https://diagnostics.invalid/",
          )
        ).json(),
      ).toEqual([]);
      return;
    }
    let received: string[] = [];
    await expect
      .poll(async () => {
        received = await (
          await diagnosticBindings.OAUTH_DIAGNOSTICS.fetch(
            "https://diagnostics.invalid/",
          )
        ).json<string[]>();
        return received.length;
      })
      .toBe(1);
    const text = received.join(" ");
    expect(text).not.toMatch(/opaque-token-canary|HEADER_CANARY/);
    if (mode === "transport") {
      expect(text).toContain("Auth binding transport interrupted");
      expect(text).toContain("Distinct caller connection cause");
      expect(JSON.stringify(result.records)).toContain("EPIPE");
      expect(
        result.records.filter((e) => e.event === "platform.error"),
      ).toHaveLength(1);
      expect(text).not.toContain("Token KV read refused");
    } else if (mode === "unconfigured") {
      expect(text).toContain("Token KV read refused");
      expect(text).toContain("Distinct token storage connection lost");
      expect(JSON.stringify(result.records)).toContain("ECONNRESET");
      expect(
        result.records.filter((e) => e.event === "platform.error"),
      ).toHaveLength(1);
      expect(
        result.records.filter(
          (e) => e.event === "oauth.token_validation_failed",
        ),
      ).toHaveLength(0);
    } else if (mode === "metadata") {
      expect(text).toContain("Client metadata upstream returned HTTP 503");
      expect(text).toContain("metadata_resolution_failed");
      expect(text).toContain("client-id-metadata-document");
      expect(text).toContain("auth.oauth.metadata");
      expect(text).not.toMatch(
        /URL_CANARY|COOKIE_CANARY|CODE_CANARY|metadata.example.com/,
      );
    } else {
      expect(text).toContain("Token KV read refused");
      expect(text).toContain("Distinct token storage connection lost");
      expect(text).toContain("ECONNRESET");
      const record = result.records.find(
        (e) => e.event === "oauth.token_validation_failed",
      );
      expect(record).toMatchObject({
        source_delivery: "scheduled",
        origin_error_id: expect.any(String),
      });
      expect(text).toContain(String(record?.origin_error_id));
      expect(
        result.records.filter((e) => e.event === "platform.error"),
      ).toHaveLength(0);
    }
  },
);
