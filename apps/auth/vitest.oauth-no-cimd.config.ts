import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "../../vitest.worker.shared.js";

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest({
        miniflare: {
          compatibilityDate: "2026-09-21",
          compatibilityFlags: ["nodejs_compat"],
          kvNamespaces: ["OAUTH_KV"],
          bindings: {
            BETTER_AUTH_URL: "http://127.0.0.1:8788",
            MCP_RESOURCE_URL: "http://localhost:8787/mcp",
          },
          outboundService() {
            throw new Error(
              "CIMD must not fetch without the strict-public flag",
            );
          },
        },
      }),
    ],
    test: { include: ["tests/runtime/oauth-no-cimd.runtime.test.ts"] },
  }),
);
