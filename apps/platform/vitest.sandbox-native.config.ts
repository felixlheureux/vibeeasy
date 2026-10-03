import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { prepareNativeImage } from "./tests/runtime/native-container-setup.js";

const nativeImage = prepareNativeImage();

// Explicit Docker-backed proof of the native foundation while application
// callers are migrated. No provider credentials or public test endpoints.
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./tests/runtime/project-sandbox-worker.ts",
      miniflare: {
        compatibilityDate: "2026-09-21",
        compatibilityFlags: ["nodejs_compat"],
        bindings: { SANDBOX_SLEEP_AFTER: "2s" },
        durableObjects: {
          PROJECT_COORDINATOR: {
            className: "ProjectCoordinator",
            useSQLite: true,
          },
          PROJECT_SANDBOX: {
            className: "ProjectSandbox",
            useSQLite: true,
            container: {
              images: [{ name: "project", image: nativeImage }],
            },
          },
        },
      },
    }),
  ],
  test: {
    globalSetup: [
      "./tests/runtime/native-container-setup.ts",
      "./tests/integration/support/integration-setup.ts",
    ],
    provide: {
      nativeImage,
      starterApplication: Object.fromEntries(
        [
          "package.json",
          "pnpm-lock.yaml",
          "pnpm-workspace.yaml",
          "vite.config.ts",
          "wrangler.jsonc",
          "tsconfig.json",
          "index.html",
          "src/App.tsx",
          "src/client/App.tsx",
          "src/client/main.tsx",
          "src/client/index.css",
          "src/server/index.ts",
          "src/server/db/schema.ts",
          "migrations/0000_right_captain_britain.sql",
        ].map((name) => [
          name,
          readFileSync(
            new URL(`../../templates/starter/${name}`, import.meta.url),
            "utf8",
          ),
        ]),
      ),
      starterFiles: Object.fromEntries(
        ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].map(
          (name) => [
            name,
            readFileSync(
              new URL(`../../templates/starter/${name}`, import.meta.url),
              "utf8",
            ),
          ],
        ),
      ),
    },
    include: ["tests/runtime/native/*.runtime.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
