import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/cloud/**/*.cloud.test.ts"],
    testTimeout: 15 * 60_000,
    hookTimeout: 60_000,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
