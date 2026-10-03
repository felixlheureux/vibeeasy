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
    globalSetup: ["./tests/runtime/native-container-setup.ts"],
    provide: {
      nativeImage,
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
    testTimeout: 30_000,
  },
});
