import { cloudflareTest } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 2,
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
        plugins: [react()],
        test: {
          name: "client",
          environment: "jsdom",
          include: ["tests/client/**/*.test.tsx"],
          setupFiles: ["./tests/client/setup.ts"],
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
