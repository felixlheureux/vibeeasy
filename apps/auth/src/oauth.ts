import { OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider";
import { agentScopes } from "@vibeeasy/contracts";
import type { Env } from "./env.js";
import type { AuthFailureCapture } from "./failure-capture.js";

export type OAuthBindings = Pick<
  Env,
  "BETTER_AUTH_URL" | "MCP_RESOURCE_URL" | "OAUTH_KV"
>;

/** Auth-owned MCP OAuth authority; Better Auth supplies human sessions. */
export function createOAuthAuthorizationServer(
  env: OAuthBindings,
  captureFailure?: AuthFailureCapture,
) {
  if (!env.OAUTH_KV) throw new TypeError("Auth requires the OAUTH_KV binding");
  return new OAuthAuthorizationServer<OAuthBindings>({
    issuer: env.BETTER_AUTH_URL,
    resources: [env.MCP_RESOURCE_URL],
    scopesSupported: [...agentScopes, "offline_access"],
    clientIdMetadataDocumentEnabled: true,
    clientRegistrationEndpoint: "/oauth/register",
    // Provider defaults own token/client lifetimes. Suppress default warnings:
    // descriptions can contain untrusted metadata; never log protocol payloads.
    onError: ({ internal }) => {
      try {
        if (
          internal.category !== "client-id-metadata-document" ||
          internal.reason !== "metadata_resolution_failed"
        )
          return;
        const detail = internal.detail;
        if (!detail || typeof detail !== "object") return;
        const message = Object.getOwnPropertyDescriptor(
          detail,
          "message",
        )?.value;
        if (typeof message !== "string" || message.length > 512) return;
        const http = /^Failed to fetch client metadata: HTTP (429|5\d\d)$/.exec(
          message,
        );
        const timeout =
          /^Client metadata fetch timed out after \d{1,6}ms$/.test(message);
        const network = [
          "fetch failed",
          "Network connection lost.",
          "Network connection lost",
          "Network connection reset.",
          "The operation was aborted.",
        ].includes(message);
        if (!http && !timeout && !network) return;
        const cause = new Error(
          http
            ? `Client metadata upstream returned HTTP ${http[1]}`
            : timeout
              ? "Client metadata fetch timed out"
              : "Client metadata network request failed",
        );
        captureFailure?.(cause, {
          phase: "auth.oauth.metadata",
          category: "operational",
          oauth_category: "client-id-metadata-document",
          provider_operation: "oauth.client_metadata",
          reason: "metadata_resolution_failed",
          ...(http ? { provider_status: http[1] } : {}),
        });
      } catch {
        /* The hook must leave provider responses/security unchanged. */
      }
    },
  });
}
