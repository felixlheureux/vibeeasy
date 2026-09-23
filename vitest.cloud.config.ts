import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/cloud/**/*.cloud.test.ts"],
    testTimeout: 20 * 60_000,
    hookTimeout: 7 * 60_000,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
