import { readFileSync } from "node:fs";
import { buildSync } from "esbuild";
import type { ViteUserConfig } from "vitest/config";
import { nativeContainerFixture } from "./native-config.js";

declare module "vitest" {
  export interface ProvidedContext {
    starterApplication: Record<string, string>;
    starterFiles: Record<string, string>;
    workingAuthWorker: string;
  }
}

export function nativeTestConfig(): ViteUserConfig {
  const { plugins, nativeImage } = nativeContainerFixture(true);

  const workingAuthWorker = buildSync({
    stdin: {
      contents: `import { betterAuth } from "better-auth";
              export default { async fetch(request, env) {
                if (!env.BETTER_AUTH_SECRET) return Response.json({ accounts: false });
                const auth = betterAuth({ secret: env.BETTER_AUTH_SECRET, baseURL: env.VIBEEASY_APP_ORIGIN, trustedOrigins: [env.VIBEEASY_APP_ORIGIN], emailAndPassword: { enabled: true, disableSignUp: true } });
                if (new URL(request.url).pathname === "/api/inspection") return Response.json({ accounts: true, origin: auth.options.baseURL, secretLength: env.BETTER_AUTH_SECRET.length, obsoleteVerifier: Object.hasOwn(env, "VIBEEASY_INTERNAL_ACCOUNTS"), processOnlyBindings: ["PATH", "HOME", "PORT", "GIT_TERMINAL_PROMPT", "npm_config_store_dir", "VIBEEASY_D1_PERSIST_PATH", "VIBEEASY_DASHBOARD_ORIGIN", "CLOUDFLARE_INCLUDE_PROCESS_ENV"].filter(key => Object.hasOwn(env, key)) });
                return auth.handler(request);
              }};`,
      resolveDir: new URL("../../../auth", import.meta.url).pathname,
    },
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    minify: true,
    external: ["node:*", "cloudflare:*"],
  }).outputFiles[0]?.text;
  if (!workingAuthWorker)
    throw new Error("Working auth Worker fixture bundle missing");

  // Explicit Docker-backed proof of the native foundation while application
  // callers are migrated. No provider credentials or public test endpoints.
  return {
    plugins,
    test: {
      globalSetup: ["./tests/runtime/native-container-setup.ts"],
      provide: {
        nativeImage,
        workingAuthWorker,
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
