import { readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { buildSync } from "esbuild";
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

const envelopes: string[] = [];
let rejectDelivery = false;
async function outboundService(request: Request) {
  const url = new URL(request.url);
  if (url.hostname === "o1.ingest.sentry.io") {
    envelopes.push(await request.text());
    return new Response("", { status: rejectDelivery ? 503 : 200 });
  }
  if (url.href === chatgpt.client_id) return Response.json(chatgpt);
  if (url.hostname === "metadata.example.com") {
    if (url.pathname === "/unavailable.json")
      return new Response(null, { status: 503 });
    if (url.pathname === "/network.json")
      throw new TypeError("Network connection lost.");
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
}
function workerScript(name: string) {
  return buildSync({
    entryPoints: [
      new URL(`./tests/runtime/${name}.mjs`, import.meta.url).pathname,
    ],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    conditions: ["workerd", "worker", "browser"],
    external: ["node:*", "cloudflare:*"],
    // Match the Node-compat require boundary for bundled CommonJS dependencies.
    banner: {
      js: 'import { createRequire as fixtureCreateRequire } from "node:module"; const require = fixtureCreateRequire("file:///oauth-fixture.js");',
    },
    alias: Object.fromEntries(
      builtinModules
        .filter((name) => !name.startsWith("node:"))
        .map((name) => [name, `node:${name}`]),
    ),
    logLevel: "silent",
  }).outputFiles[0]?.text as string;
}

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
          outboundService,
          serviceBindings: {
            OAUTH_CONSUMER: "oauth-consumer",
            OAUTH_DIAGNOSTICS: async (request) => {
              if (request.method === "DELETE") {
                envelopes.length = 0;
                rejectDelivery = false;
              }
              if (request.method === "POST") rejectDelivery = true;
              return Response.json(envelopes);
            },
          },
          workers: [
            {
              name: "oauth-origin",
              modules: true,
              script: workerScript("oauth-origin-worker"),
              compatibilityDate: wrangler.compatibility_date,
              compatibilityFlags: wrangler.compatibility_flags,
              bindings: {
                ...wrangler.vars,
                SENTRY_AUTH_DSN:
                  "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/2",
              },
              kvNamespaces: ["OAUTH_KV"],
              outboundService,
            },
            {
              name: "oauth-origin-unconfigured",
              modules: true,
              script: workerScript("oauth-origin-worker"),
              compatibilityDate: wrangler.compatibility_date,
              compatibilityFlags: wrangler.compatibility_flags,
              bindings: wrangler.vars,
              kvNamespaces: ["OAUTH_KV"],
              outboundService,
            },
            {
              name: "oauth-consumer",
              modules: true,
              script: workerScript("oauth-consumer-worker"),
              compatibilityDate: wrangler.compatibility_date,
              compatibilityFlags: wrangler.compatibility_flags,
              bindings: {
                ...wrangler.vars,
                SENTRY_PLATFORM_DSN:
                  "https://abcdef0123456789abcdef0123456789@o1.ingest.sentry.io/3",
              },
              serviceBindings: {
                AUTH: "oauth-origin",
                AUTH_UNCONFIGURED: "oauth-origin-unconfigured",
              },
              outboundService,
            },
          ],
        },
      }),
    ],
    test: { include: ["tests/runtime/oauth.runtime.test.ts"] },
  }),
);
