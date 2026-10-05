import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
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
    test: {
      server: {
        deps: {
          inline: ["@cloudflare/sandbox", "@cloudflare/workers-oauth-provider"],
        },
      },
      include: ["tests/integration/**/*.integration.test.ts"],
      exclude: ["tests/integration/oauth-browser.integration.test.ts"],
      globalSetup: ["./tests/integration/support/integration-setup.ts"],
    },
  }),
);
