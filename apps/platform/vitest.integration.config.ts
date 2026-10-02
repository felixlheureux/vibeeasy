import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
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
  test: {
    include: ["tests/integration/**/*.integration.test.ts"],
    exclude: [
      "tests/integration/oauth-browser.integration.test.ts",
      "tests/integration/dashboard-handoff-browser.integration.test.ts",
    ],
    globalSetup: ["./tests/integration/support/integration-setup.ts"],
  },
});
