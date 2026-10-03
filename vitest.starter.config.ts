import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";

import workerConfig from "./vitest.worker.shared.js";

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest(async () => ({
        wrangler: { configPath: "./templates/starter/wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: await readD1Migrations(
              "./templates/starter/migrations",
            ),
          },
        },
      })),
    ],
    test: { include: ["tests/starter.runtime.test.ts"] },
  }),
);
