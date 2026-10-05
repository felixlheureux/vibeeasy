import { OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider";
import { agentScopes } from "@vibeeasy/contracts";
import type { Env } from "./env.js";

export type OAuthBindings = Pick<
  Env,
  "BETTER_AUTH_URL" | "MCP_RESOURCE_URL" | "OAUTH_KV"
>;

/** Auth-owned protocol foundation. Public routing remains Better Auth until Task 238. */
export function createOAuthAuthorizationServer(env: OAuthBindings) {
  if (!env.OAUTH_KV) throw new TypeError("Auth requires the OAUTH_KV binding");
  return new OAuthAuthorizationServer<OAuthBindings>({
    issuer: env.BETTER_AUTH_URL,
    resources: [env.MCP_RESOURCE_URL],
    scopesSupported: [...agentScopes, "offline_access"],
    clientIdMetadataDocumentEnabled: true,
    clientRegistrationEndpoint: "/oauth/register",
    // Provider defaults own token/client lifetimes. Suppress default warnings:
    // descriptions can contain untrusted metadata; never log protocol payloads.
    onError: () => {},
  });
}
