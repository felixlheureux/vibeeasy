import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "./vitest.worker.shared.js";

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest(async () => ({
        wrangler: { configPath: "./templates/app/wrangler.jsonc" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: await readD1Migrations(
              "./templates/app/migrations",
            ),
          },
        },
      })),
    ],
    test: { include: ["tests/app.runtime.test.ts"] },
  }),
);
