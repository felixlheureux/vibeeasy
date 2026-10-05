import { readFileSync } from "node:fs";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";

import workerConfig from "../../vitest.worker.shared.js";

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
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
