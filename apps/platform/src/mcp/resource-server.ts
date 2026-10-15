import {
  OAuthError,
  OAuthResourceServer,
} from "@cloudflare/workers-oauth-provider";
import type { Env } from "../env.js";
import {
  diagnosticData,
  enrichError,
  projectPrivateError,
  VibeEasyError,
} from "../errors.js";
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
    validateToken: (bindings) => async (resource, token) => {
      try {
        return await bindings.AUTH.validateToken(resource, token);
      } catch (error) {
        if (
          error instanceof OAuthError &&
          ["invalid_token", "insufficient_scope"].includes(error.code)
        )
          throw error;
        try {
          const origin = diagnosticData(error, "authOrigin");
          const id = diagnosticData(origin, "error_id");
          if (
            diagnosticData(origin, "version") === 1 &&
            diagnosticData(origin, "delivery") === "scheduled" &&
            typeof id === "string" &&
            /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)
          ) {
            telemetry.emit("warn", "oauth.token_validation_failed", {
              origin_error_id: id,
              source_delivery: "scheduled",
            });
          } else {
            // Use the existing protected projection and exact-token redaction.
            const projected = projectPrivateError(error, [token]);
            const copies = new Map<number, Error>([[0, projected.exception]]);
            for (const node of projected.evidence.nodes) {
              const parent =
                node.parent === undefined ? undefined : copies.get(node.parent);
              const copy =
                node.id === 0
                  ? projected.exception
                  : node.relation === "cause"
                    ? parent?.cause
                    : parent instanceof AggregateError
                      ? parent.errors[node.index ?? 0]
                      : undefined;
              if (!(copy instanceof Error)) continue;
              copies.set(node.id, copy);
              if (node.fields) Object.assign(copy, node.fields);
            }
            telemetry.capture(
              enrichError(projected.exception, {
                phase: "auth.oauth.validate_token.rpc",
              }),
            );
          }
        } catch {
          /* Diagnostic failure must not replace provider challenge semantics. */
        }
        throw error;
      }
    },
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
