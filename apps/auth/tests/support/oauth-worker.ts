import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

/** Full Auth Worker, real workerd crypto/KV and PostgreSQL; only CIMD response bytes substituted. */
export async function startOAuthWorker(databaseUrl: string, origin?: string) {
  const wrangler = JSON.parse(
    await readFile(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
  );
  const chatgpt = JSON.parse(
    await readFile(
      new URL("../fixtures/chatgpt-client.json", import.meta.url),
      "utf8",
    ),
  );
  const bundle = await build({
    entryPoints: [new URL("../../src/index.ts", import.meta.url).pathname],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    banner: {
      js: 'import { createRequire } from "node:module"; const require = createRequire("/");',
    },
    conditions: ["workerd", "worker", "browser"],
    external: ["node:*", "cloudflare:*"],
  });
  const output = bundle.outputFiles[0];
  if (!output) throw new Error("Auth Worker bundle missing");
  const mf = new Miniflare({
    workers: [
      {
        config: {
          name: "auth-oauth-fixture",
          compatibilityDate: wrangler.compatibility_date,
          compatibilityFlags: wrangler.compatibility_flags,
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { type: "esm", contents: output.text } },
          },
          env: {
            OAUTH_KV: { type: "kv" },
            HYPERDRIVE: {
              type: "hyperdrive",
              id: "fixture",
              dev: { connectionString: databaseUrl },
            },
            BETTER_AUTH_URL: {
              type: "json",
              value: origin ?? "http://localhost:8788",
            },
            BETTER_AUTH_SECRET: {
              type: "json",
              value: "test-secret-at-least-thirty-two-characters",
            },
            MCP_RESOURCE_URL: {
              type: "json",
              value: "http://localhost:8787/mcp",
            },
          },
        },
        dev: {
          outboundService: {
            type: "node-handler",
            handler(request, response) {
              const url = new URL(
                request.url ?? "/",
                `https://${request.headers.host}`,
              );
              if (url.href === chatgpt.client_id) {
                response.writeHead(200, { "Content-Type": "application/json" });
                response.end(JSON.stringify(chatgpt));
              } else if (
                url.href === "https://metadata.example.com/unavailable.json"
              ) {
                response.writeHead(503).end();
              } else {
                response.writeHead(502).end("Unexpected Auth fixture egress");
              }
            },
          },
        },
      },
    ],
  });
  try {
    await mf.ready;
    return mf;
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
