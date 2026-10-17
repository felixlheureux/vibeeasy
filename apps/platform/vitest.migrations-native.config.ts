import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import {
  nativeDockerHost,
  prepareNativeImage,
} from "./tests/runtime/native-container-setup.js";

const nativeImage = prepareNativeImage(
  "vibeeasy-production-migrations-native:local",
);
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./tests/runtime/migration-runner-worker.ts",
      miniflare: {
        containerEngine: nativeDockerHost(),
        bindings: {
          CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
          PRODUCTION_D1_API_TOKEN: "owned-offline-migration-canary",
        },
        compatibilityDate: "2026-09-21",
        compatibilityFlags: [
          "nodejs_compat",
          "durable_object_io_tasks_prevent_eviction",
        ],
        r2Buckets: ["DEVELOPMENT_SOURCE_BACKUPS"],
        durableObjects: {
          PRODUCTION_MIGRATION_RUNNER: {
            className: "ProductionMigrationRunner",
            useSQLite: true,
            container: { images: [{ name: "migration", image: nativeImage }] },
          },
        },
      },
    }),
  ],
  test: {
    globalSetup: ["./tests/runtime/native-container-setup.ts"],
    provide: { nativeImage },
    include: ["tests/runtime/native/production-migrations.runtime.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    retry: 0,
  },
});
