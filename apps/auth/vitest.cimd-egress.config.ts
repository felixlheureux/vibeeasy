import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig, mergeConfig } from "vitest/config";
import workerConfig from "../../vitest.worker.shared.js";

export default mergeConfig(
  workerConfig,
  defineConfig({
    plugins: [
      cloudflareTest({
        miniflare: {
          compatibilityDate: "2026-09-21",
          compatibilityFlags: ["nodejs_compat"],
        },
      }),
    ],
    test: { include: ["tests/egress/*.runtime.test.ts"] },
  }),
);
