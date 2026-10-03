import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          SANDBOX_ACCESS_SECRET: "preview-secret-at-least-thirty-two-bytes",
        },
        workers: [
          {
            name: "vibeeasy-auth",
            modules: true,
            script:
              'export default { fetch() { return new Response(JSON.stringify({ user: { id: "test-user" } }), { headers: { "Content-Type": "application/json" } }); } };',
          },
        ],
      },
    }),
  ],
  test: {
    include: ["tests/runtime/*.runtime.test.ts"],
    testTimeout: 30000,
  },
});
