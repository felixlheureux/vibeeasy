import { readFileSync } from "node:fs";
import { buildSync } from "esbuild";
import type { ViteUserConfig } from "vitest/config";
import {
  basicDependencyFiles,
  basicTestApplication,
} from "../support/basic-application.js";
import { nativeContainerFixture } from "./native-config.js";

declare module "vitest" {
  export interface ProvidedContext {
    testApplication: Record<string, string>;
    dependencyFiles: Record<string, string>;
    workingAuthWorker: string;
    namespaceOwnershipProof: string;
  }
}

export function nativeTestConfig(imageBase?: string): ViteUserConfig {
  const { plugins, nativeImage } = nativeContainerFixture(true, imageBase);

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
        namespaceOwnershipProof: readFileSync(
          new URL("../support/namespace-ownership.mjs", import.meta.url)
            .pathname,
          "utf8",
        ),
        nativeImage,
        workingAuthWorker,
        testApplication: basicTestApplication,
        dependencyFiles: basicDependencyFiles,
      },
      fileParallelism: false,
      testTimeout: 30_000,
      retry: 0,
    },
  };
}
