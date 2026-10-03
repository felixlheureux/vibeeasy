import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { server: { deps: { inline: ["@cloudflare/sandbox"] } } },
  resolve: {
    alias: {
      "cloudflare:workers": fileURLToPath(
        new URL(
          "./tests/integration/support/cloudflare-workers.ts",
          import.meta.url,
        ),
      ),
    },
  },
});
