import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { build } from "esbuild";
import { Miniflare, type MiniflareOptions } from "miniflare";

/** Full Auth Worker, real workerd crypto/KV and PostgreSQL; only CIMD response bytes substituted. */
export async function startOAuthWorker(
  databaseUrl: string,
  origin?: string,
  resource = "http://localhost:8787/mcp",
  withResourceWorker = false,
) {
  const wrangler = JSON.parse(
    await readFile(new URL("../../wrangler.jsonc", import.meta.url), "utf8"),
  );
  const chatgpt = JSON.parse(
    await readFile(
      new URL("../fixtures/chatgpt-client.json", import.meta.url),
      "utf8",
    ),
  );
  const buildOptions = {
    bundle: true,
    write: false as const,
    format: "esm" as const,
    platform: "node" as const,
    banner: {
      js: 'import { createRequire } from "node:module"; const require = createRequire("/");',
    },
    conditions: ["workerd", "worker", "browser"],
    external: ["node:*", "cloudflare:*"],
  };
  const bundle = await build({
    ...buildOptions,
    entryPoints: [new URL("../../src/entrypoint.ts", import.meta.url).pathname],
  });
  const resourceBundle = withResourceWorker
    ? await build({
        ...buildOptions,
        entryPoints: [
          new URL("../../../platform/src/index.ts", import.meta.url).pathname,
        ],
      })
    : undefined;
  const output = bundle.outputFiles[0];
  if (!output) throw new Error("Auth Worker bundle missing");
  const resourceOutput = resourceBundle?.outputFiles[0];
  if (withResourceWorker && !resourceOutput)
    throw new Error("Platform Worker bundle missing");
  const resourceWorker:
    | NonNullable<MiniflareOptions["workers"]>[number]
    | undefined = resourceOutput
    ? {
        config: {
          name: "platform-oauth-fixture",
          compatibilityDate: wrangler.compatibility_date,
          compatibilityFlags: ["nodejs_compat"],
          manifest: {
            mainModule: "index.js",
            modules: {
              "index.js": {
                type: "esm" as const,
                contents: resourceOutput.text,
              },
            },
          },
          env: {
            AUTH: { type: "worker" as const, worker: "auth-oauth-fixture" },
            HYPERDRIVE: {
              type: "hyperdrive" as const,
              id: "fixture",
              dev: { connectionString: databaseUrl },
            },
            BETTER_AUTH_URL: {
              type: "json" as const,
              value: origin ?? "http://localhost:8788",
            },
            AUTH_ISSUER_URL: {
              type: "json" as const,
              value: origin ?? "http://localhost:8788",
            },
            MCP_RESOURCE_URL: { type: "json" as const, value: resource },
          },
        },
        dev: {
          outboundService: {
            type: "node-handler" as const,
            handler(_request: IncomingMessage, response: ServerResponse) {
              response.writeHead(502).end("Unexpected Platform fixture egress");
            },
          },
        },
      }
    : undefined;
  const mf = new Miniflare({
    workers: [
      ...(resourceWorker ? [resourceWorker] : []),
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
              value: resource,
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
