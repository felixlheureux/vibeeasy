import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    resolve: {
      alias: {
        "cloudflare:workers": fileURLToPath(
          new URL("./tests/support/cloudflare-workers.ts", import.meta.url),
        ),
      },
    },
    test: {
      server: { deps: { inline: ["@cloudflare/workers-oauth-provider"] } },
      include: ["tests/**/*.integration.test.ts"],
      globalSetup: ["./tests/integration-setup.ts"],
      fileParallelism: false,
    },
  }),
);
