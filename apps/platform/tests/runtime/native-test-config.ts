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
                if (new URL(request.url).pathname === "/api/internal/accounts/first-user") {
                  try {
                    if (!env.VIBEEASY_INTERNAL_ACCOUNTS) return Response.json({error:"projection_missing"}, {status:401});
                    const e = await request.json(), v = JSON.parse(env.VIBEEASY_INTERNAL_ACCOUNTS);
                    if (e.origin !== new URL(request.url).origin) return Response.json({error:"origin_mismatch",actual_origin:new URL(request.url).origin}, {status:401});
                    if (e.operation !== "status" || Object.keys(e.body).length || e.origin !== v.origin || e.target !== v.target || e.project_id !== v.project_id || e.issued_at > Date.now() || e.expires_at <= Date.now()) return Response.json({error:"envelope_mismatch"}, {status:401});
                    const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");
                    const decode = text => Uint8Array.from(atob(text.replaceAll("-","+").replaceAll("_","/")), c => c.charCodeAt(0));
                    const digest = encode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("[]")));
                    const bytes = new TextEncoder().encode(JSON.stringify(["vibeeasy-internal-accounts-v1",e.project_id,e.target,e.origin,"POST","/api/internal/accounts/first-user",e.operation,e.issued_at,e.expires_at,e.nonce,digest]));
                    const key = await crypto.subtle.importKey("raw",decode(v.public_key),"Ed25519",false,["verify"]);
                    if (await crypto.subtle.verify("Ed25519",key,decode(e.signature),bytes)) return Response.json({state:"available"});
                  } catch { return Response.json({error:"verification_exception"}, {status:401}); }
                  return Response.json({error:"signature_mismatch"}, {status:401});
                }
                if (!env.BETTER_AUTH_SECRET) return Response.json({ accounts: false });
                const auth = betterAuth({ secret: env.BETTER_AUTH_SECRET, baseURL: env.VIBEEASY_APP_ORIGIN, trustedOrigins: [env.VIBEEASY_APP_ORIGIN], emailAndPassword: { enabled: true, disableSignUp: true } });
                if (new URL(request.url).pathname === "/api/inspection") return Response.json({ accounts: true, origin: auth.options.baseURL, secretLength: env.BETTER_AUTH_SECRET.length, processOnlyBindings: ["PATH", "HOME", "PORT", "GIT_TERMINAL_PROMPT", "npm_config_store_dir", "VIBEEASY_D1_PERSIST_PATH", "VIBEEASY_DASHBOARD_ORIGIN", "CLOUDFLARE_INCLUDE_PROCESS_ENV"].filter(key => Object.hasOwn(env, key)) });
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
