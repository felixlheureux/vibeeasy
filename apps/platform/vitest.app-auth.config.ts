import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { LOCAL_APP_ORIGIN } from "@vibeeasy/config";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "../../vitest.worker.shared.js";

// Platform-managed inputs against the unchanged immutable App authoring source.
const appRoot = new URL("../../templates/app/", import.meta.url);
export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest(async () => ({
        wrangler: {
          configPath: fileURLToPath(new URL("wrangler.jsonc", appRoot)),
        },
        miniflare: {
          bindings: {
            BETTER_AUTH_SECRET:
              "managed-local-auth-fixture-secret-at-least-32-bytes",
            VIBEEASY_APP_ORIGIN: LOCAL_APP_ORIGIN,
            VIBEEASY_APP_LOCAL_ORIGIN: LOCAL_APP_ORIGIN,
            TEST_MIGRATIONS: await readD1Migrations(
              fileURLToPath(new URL("migrations", appRoot)),
            ),
          },
        },
      })),
    ],
    test: { include: ["tests/app-auth/*.runtime.test.ts"] },
  }),
);
