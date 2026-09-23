import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/cloud/**/*.cloud.test.ts"],
    testTimeout: 15 * 60_000,
    hookTimeout: 60_000,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
