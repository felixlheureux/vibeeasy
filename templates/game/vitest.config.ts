import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } }),
        ],
        test: {
          name: "worker",
          include: ["tests/worker/**/*.runtime.test.ts"],
          retry: 0,
        },
      },
      {
        test: {
          name: "node",
          include: ["tests/node/**/*.unit.test.ts"],
          retry: 0,
        },
      },
    ],
  },
});
