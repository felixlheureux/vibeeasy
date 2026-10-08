import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { transform } from "esbuild";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "../../vitest.worker.shared.js";
import retainedAppV1 from "./src/projects/templates/app-v1.json" with {
  type: "json",
};

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      // Platform provisioning remains live until Task 349. Prove its verifier
      // against retained App v1, never the evolving authoring source or a copy.
      {
        name: "retained-app-v1-account-proof",
        resolveId(id) {
          if (
            id === "virtual:retained-app-v1/protocol.ts" ||
            id === "virtual:retained-app-v1/auth.ts"
          )
            return `\0${id}`;
        },
        async load(id) {
          const source =
            id === "\0virtual:retained-app-v1/protocol.ts"
              ? retainedAppV1["src/server/accounts/protocol.ts"].replace(
                  '"../../shared/contracts/auth"',
                  '"virtual:retained-app-v1/auth.ts"',
                )
              : id === "\0virtual:retained-app-v1/auth.ts"
                ? retainedAppV1["src/shared/contracts/auth.ts"]
                : undefined;
          if (source !== undefined)
            return (await transform(source, { loader: "ts", format: "esm" }))
              .code;
        },
      },
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          workflows: {
            WORKFLOW_PROOF: {
              name: "workflow-proof",
              className: "WorkflowProof",
              scriptName: "workflow-proof",
            },
            WORKFLOW_HOLD: {
              name: "workflow-hold",
              className: "WorkflowHold",
              scriptName: "workflow-proof",
            },
          },
          bindings: {
            SANDBOX_ACCESS_SECRET: "preview-secret-at-least-thirty-two-bytes",
          },
          workers: [
            {
              name: "workflow-proof",
              modules: true,
              script: readFileSync(
                new URL(
                  "./tests/runtime/workflow-proof-worker.js",
                  import.meta.url,
                ),
                "utf8",
              ),
              compatibilityDate: "2026-09-21",
            },
            {
              name: "vibeeasy-auth",
              modules: true,
              script:
                'export default { fetch() { return new Response(JSON.stringify({ user: { id: "test-user" } }), { headers: { "Content-Type": "application/json" } }); } };',
            },
          ],
        },
      }),
    ],
    test: {
      include: ["tests/runtime/*.runtime.test.ts"],
      testTimeout: 30000,
    },
  }),
);
