import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { prepareNativeImage } from "./tests/runtime/native-container-setup.js";

const nativeImage = prepareNativeImage(
  "vibeeasy-deployment-builds-native:local",
);
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./tests/runtime/build-runner-worker.ts",
      miniflare: {
        compatibilityDate: "2026-09-21",
        compatibilityFlags: [
          "nodejs_compat",
          "durable_object_io_tasks_prevent_eviction",
        ],
        bindings: {
          CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
          PRODUCTION_D1_API_TOKEN: "owned-fixture-token",
          SANDBOX_ACCESS_SECRET: "owned-fixture-secret",
        },
        r2Buckets: ["DEVELOPMENT_SOURCE_BACKUPS", "DEPLOYMENT_ARTIFACTS"],
        durableObjects: {
          DEPLOYMENT_BUILD_RUNNER: {
            className: "DeploymentBuildRunner",
            useSQLite: true,
            container: { images: [{ name: "build", image: nativeImage }] },
          },
        },
      },
    }),
  ],
  test: {
    globalSetup: ["./tests/runtime/native-container-setup.ts"],
    provide: { nativeImage },
    include: ["tests/runtime/native/deployment-build.runtime.test.ts"],
    fileParallelism: false,
    testTimeout: 120_000,
    retry: 0,
  },
});
