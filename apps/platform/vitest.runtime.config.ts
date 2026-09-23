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
      },
    }),
  ],
  test: { include: ["tests/**/*.runtime.test.ts"], testTimeout: 15000 },
});
