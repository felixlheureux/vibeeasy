import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import {
  nativeDockerHost,
  prepareNativeImage,
} from "./tests/runtime/native-container-setup.js";

const nativeImage = prepareNativeImage(
  "vibeeasy-deployment-builds-native:local",
);
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./tests/runtime/build-runner-worker.ts",
      miniflare: {
        containerEngine: nativeDockerHost(),
        compatibilityDate: "2026-09-21",
        compatibilityFlags: [
          "nodejs_compat",
          "durable_object_io_tasks_prevent_eviction",
        ],
        bindings: {
          ASTRO_BUILD_FIXTURE: JSON.stringify(
            Object.fromEntries(
              [
                "package.json",
                "pnpm-lock.yaml",
                "pnpm-workspace.yaml",
                "astro.config.mjs",
                "wrangler.json",
                "src/pages/index.astro",
                "src/pages/health.ts",
                "src/pages/blog/[slug].astro",
              ].map((name) => [
                name,
                readFileSync(
                  new URL(
                    `../../tests/fixtures/astro-cloudflare/${name}`,
                    import.meta.url,
                  ),
                  "utf8",
                ),
              ]),
            ),
          ),
          CLOUDFLARE_ACCOUNT_ID: "1".repeat(32),
          PRODUCTION_D1_API_TOKEN: "owned-fixture-token",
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
