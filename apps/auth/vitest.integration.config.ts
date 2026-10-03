import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: ["tests/**/*.integration.test.ts"],
      globalSetup: ["./tests/integration-setup.ts"],
      fileParallelism: false,
    },
  }),
);
