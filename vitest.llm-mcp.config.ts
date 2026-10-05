import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const platformRequire = createRequire(
  new URL("./apps/platform/package.json", import.meta.url),
);

export default defineConfig({
  resolve: {
    alias: [
      // Root test files must resolve the same unused provider boundary as Platform.
      {
        find: /^@cloudflare\/sandbox$/,
        replacement: platformRequire.resolve("@cloudflare/sandbox"),
      },
      {
        find: "cloudflare:workers",
        replacement: fileURLToPath(
          new URL(
            "./apps/platform/tests/integration/support/cloudflare-workers.ts",
            import.meta.url,
          ),
        ),
      },
    ],
  },
  test: {
    server: {
      deps: {
        inline: ["@cloudflare/sandbox", "@cloudflare/workers-oauth-provider"],
      },
    },
    include: ["tests/llm-mcp/**/*.llm.test.ts"],
    globalSetup: [
      "./apps/platform/tests/integration/support/integration-setup.ts",
    ],
    fileParallelism: false,
    maxWorkers: 1,
  },
});
