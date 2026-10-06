import { readFileSync } from "node:fs";
import type { ViteUserConfig } from "vitest/config";
import { nativeContainerFixture } from "./native-config.js";

declare module "vitest" {
  export interface ProvidedContext {
    starterApplication: Record<string, string>;
    starterFiles: Record<string, string>;
  }
}

export function nativeTestConfig(): ViteUserConfig {
  const { plugins, nativeImage } = nativeContainerFixture(true);

  // Explicit Docker-backed proof of the native foundation while application
  // callers are migrated. No provider credentials or public test endpoints.
  return {
    plugins,
    test: {
      globalSetup: ["./tests/runtime/native-container-setup.ts"],
      provide: {
        nativeImage,
        starterApplication: Object.fromEntries(
          [
            "package.json",
            "pnpm-lock.yaml",
            "pnpm-workspace.yaml",
            "vite.config.ts",
            "working-app-bridge.ts",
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
              new URL(`../../../../templates/starter/${name}`, import.meta.url),
              "utf8",
            ),
          ]),
        ),
        starterFiles: Object.fromEntries(
          ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].map(
            (name) => [
              name,
              readFileSync(
                new URL(
                  `../../../../templates/starter/${name}`,
                  import.meta.url,
                ),
                "utf8",
              ),
            ],
          ),
        ),
      },
      fileParallelism: false,
      testTimeout: 30_000,
      retry: 0,
    },
  };
}
