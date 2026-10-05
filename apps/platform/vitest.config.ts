import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: ["src/**/*.test.ts"],
      server: {
        deps: {
          inline: ["@cloudflare/sandbox", "@cloudflare/workers-oauth-provider"],
        },
      },
    },
    resolve: {
      alias: {
        "cloudflare:workflows": fileURLToPath(
          new URL(
            "./tests/integration/support/cloudflare-workers.ts",
            import.meta.url,
          ),
        ),
        "cloudflare:workers": fileURLToPath(
          new URL(
            "./tests/integration/support/cloudflare-workers.ts",
            import.meta.url,
          ),
        ),
      },
    },
  }),
);
