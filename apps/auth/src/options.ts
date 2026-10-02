import { cimd } from "@better-auth/cimd";
import { mcp } from "@better-auth/mcp";
import {
  agentScopes,
  DASHBOARD_HANDOFF_TTL_SECONDS,
} from "@vibeeasy/contracts";
import { jwt } from "better-auth/plugins";
import { oneTimeToken } from "better-auth/plugins/one-time-token";

import { failClosedCimdFetch, rejectUnconfiguredCimdFetch } from "./cimd.js";

export { failClosedCimdFetch, rejectUnconfiguredCimdFetch };

export interface AuthOptionsOverrides {
  rateLimitEnabled?: boolean;
}

/**
 * Dynamic Client Registration compatibility plugin.
 *
 * MCP 2026-07-28 prefers CIMD over DCR. DCR is provided strictly as a
 * legacy compatibility fallback for public clients and hosted clients such as Gemini.
 *
 * Enforces that all dynamic client registration at /oauth2/register
 * accepts explicit "none" or "client_secret_post" profiles with mandatory PKCE.
 * Better Auth owns secret issuance; registration grants no user authorization.
 * Unsupported or omitted auth methods remain rejected.
 */
export function dcrPublicClientEnforcementPlugin() {
  return {
    id: "dcr-public-client-enforcement",
    onRequest: async (req: Request) => {
      if (req.method !== "POST") return;
      const url = new URL(req.url);
      if (
        !url.pathname.endsWith("/oauth2/register") &&
        !url.pathname.endsWith("/oauth2/register/")
      ) {
        return;
      }

      // Public registration has one explicit profile regardless of headers.
      // SDK-authenticated managed creation uses /oauth2/create-client instead.

      let body: Record<string, unknown> | null = null;
      try {
        body = (await req.clone().json()) as Record<string, unknown>;
      } catch {
        return; // Allow Better Auth to handle invalid JSON syntax
      }

      if (body && typeof body === "object") {
        if (
          body.token_endpoint_auth_method !== "none" &&
          body.token_endpoint_auth_method !== "client_secret_post"
        ) {
          return {
            response: new Response(
              JSON.stringify({
                error: "invalid_client_metadata",
                error_description:
                  "Dynamic client registration requires token_endpoint_auth_method 'none' or 'client_secret_post'",
              }),
              {
                status: 400,
                headers: {
                  "Content-Type": "application/json",
                  "Cache-Control": "no-store",
                  Pragma: "no-cache",
                },
              },
            ),
          };
        }
      }
    },
  };
}

export function authOptions(
  baseURL: string,
  resourceURL?: string,
  overrides?: AuthOptionsOverrides,
) {
  const resource = resourceURL ?? new URL("/mcp", baseURL).toString();
  return {
    baseURL,
    emailAndPassword: { enabled: true },
    // HTTP cannot generate/redeem SDK tokens or obtain session-bearing JSON.
    // The supported server API remains available to the handoff owner.
    disabledPaths: ["/one-time-token/generate", "/one-time-token/verify"],
    rateLimit: {
      storage: "database" as const,
      modelName: "rateLimit",
      enabled: overrides?.rateLimitEnabled ?? false,
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
    plugins: [
      jwt(),
      oneTimeToken({
        disableClientRequest: true,
        storeToken: "hashed",
        expiresIn: DASHBOARD_HANDOFF_TTL_SECONDS / 60,
      }),
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        allowPublicClientPrelogin: true,
        resource,
        scopes: [...agentScopes, "offline_access"],
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationRequirePKCE: true,
        clientRegistrationDefaultScopes: [...agentScopes, "offline_access"],
        clientRegistrationAllowedScopes: [...agentScopes, "offline_access"],
        clientRegistrationAllowedResources: [resource],
        rateLimit: {
          register: {
            window: 60,
            max: 5,
          },
        },
      }),
      dcrPublicClientEnforcementPlugin(),
      cimd({
        fetchClientMetadataResource: failClosedCimdFetch,
        metadataProfile: "mcp-2026-07-28" as const,
      }),
    ],
  };
}
