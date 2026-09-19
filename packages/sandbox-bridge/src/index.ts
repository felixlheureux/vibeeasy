import type { ExecutionContext } from "@cloudflare/workers-types";
import type { Env, BridgeErrorResponse } from "./types.js";
import { Sandbox } from "./bridge_do.js";
import { authenticateBearer } from "./auth.js";
import { verifyAndExtractPreviewId } from "./tokens.js";
import { UnauthorizedError } from "./types.js";

// Export the Durable Object class for Wrangler runtime binding
export { Sandbox };

// Export the Worker default fetch handler
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // 1. Worker-fronted preview URL routing: /p/:token/*
    if (url.pathname.startsWith("/p/")) {
      const parts = url.pathname.slice(3).split("/");
      const token = parts[0];
      const secret = env.PREVIEW_SIGNING_SECRET || env.BRIDGE_AUTH_TOKEN || "test-secret";

      const previewId = await verifyAndExtractPreviewId(token, secret);
      if (!previewId) {
        return new Response("Invalid or unauthorized preview token", {
          status: 404,
          headers: { "Content-Type": "text/plain" },
        });
      }

      const doId = env.Sandbox.idFromName(previewId);
      const stub = env.Sandbox.get(doId);
      return await stub.fetch(request);
    }

    // 2. Control plane internal API: /v1/previews/:preview_id/...
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length >= 3 && segments[0] === "v1" && segments[1] === "previews") {
      try {
        const authHeader = request.headers.get("Authorization");
        authenticateBearer(authHeader, env.BRIDGE_AUTH_TOKEN, env.ALLOW_INSECURE_TEST_AUTH);
      } catch (err: any) {
        if (err instanceof UnauthorizedError) {
          const errResp: BridgeErrorResponse = {
            error: "unauthorized",
            code: err.code,
            message: err.message,
          };
          return new Response(JSON.stringify(errResp), {
            status: err.statusCode,
            headers: { "Content-Type": "application/json" },
          });
        }
        throw err;
      }

      const previewId = segments[2];
      const doId = env.Sandbox.idFromName(previewId);
      const stub = env.Sandbox.get(doId);
      return await stub.fetch(request);
    }

    const notFound: BridgeErrorResponse = {
      error: "not_found",
      code: "NOT_FOUND",
      message: "route not found",
    };
    return new Response(JSON.stringify(notFound), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  },
};
