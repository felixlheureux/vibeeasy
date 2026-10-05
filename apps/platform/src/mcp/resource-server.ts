import { OAuthResourceServer } from "@cloudflare/workers-oauth-provider";
import type { Env } from "../env.js";
import { VibeEasyError } from "../errors.js";
import type { Telemetry } from "../observability.js";
import { handleAuthorizedMcp } from "./server.js";

/** Request-local composition: the provider owns discovery, challenges and validation. */
export function handleMcp(
  request: Request,
  env: Env,
  telemetry: Telemetry,
  ctx: ExecutionContext,
): Promise<Response> {
  const server = new OAuthResourceServer<Env, { userId: string }>({
    resourceMetadata: {
      resource: env.MCP_RESOURCE_URL,
      authorization_servers: [env.AUTH_ISSUER_URL],
    },
    // Discovery itself needs no operation scope. Consent selects from the Auth
    // catalogue; the existing tool runner enforces each requested operation.
    validateToken: (bindings) => (resource, token) =>
      bindings.AUTH.validateToken(resource, token),
    handler: {
      fetch(authorizedRequest, bindings, context) {
        if (
          !context.props ||
          typeof context.props.userId !== "string" ||
          !context.props.userId
        ) {
          throw new VibeEasyError("auth.required");
        }
        if (authorizedRequest.method !== "POST") {
          return new Response("Method Not Allowed", {
            status: 405,
            headers: { Allow: "POST, OPTIONS" },
          });
        }
        return handleAuthorizedMcp(
          authorizedRequest,
          bindings,
          telemetry,
          { userId: context.props.userId },
          new Set(context.auth.scope),
          (pending) => ctx.waitUntil(pending),
        );
      },
    },
  });
  return server.fetch(request, env, ctx);
}
