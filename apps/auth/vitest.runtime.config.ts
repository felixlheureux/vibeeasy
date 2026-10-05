import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "../../vitest.worker.shared.js";

const wrangler = JSON.parse(
  readFileSync(new URL("./wrangler.jsonc", import.meta.url), "utf8"),
);
const chatgpt = JSON.parse(
  readFileSync(
    new URL("./tests/fixtures/chatgpt-client.json", import.meta.url),
    "utf8",
  ),
);

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest({
        miniflare: {
          compatibilityDate: wrangler.compatibility_date,
          compatibilityFlags: wrangler.compatibility_flags,
          kvNamespaces: ["OAUTH_KV"],
          bindings: wrangler.vars,
          // Only external metadata bytes are substituted. Protocol, crypto, cache
          // and KV execute in real workerd; unexpected egress fails closed.
          outboundService(request) {
            const url = new URL(request.url);
            if (url.href === chatgpt.client_id) return Response.json(chatgpt);
            if (url.hostname === "metadata.example.com") {
              if (url.pathname === "/unavailable.json")
                return new Response(null, { status: 503 });
              if (url.pathname === "/invalid.json")
                return Response.json({ client_id: url.href });
              if (url.pathname === "/private-only.json")
                return Response.json({
                  ...chatgpt,
                  client_id: url.href,
                  token_endpoint_auth_methods_supported: ["private_key_jwt"],
                });
            }
            throw new Error("Unexpected OAuth test egress (including JWKS)");
          },
        },
      }),
    ],
    test: { include: ["tests/runtime/oauth.runtime.test.ts"] },
  }),
);
