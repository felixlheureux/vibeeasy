import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: ["tests/**/*.test.ts"],
      exclude: ["tests/**/*.integration.test.ts", "tests/**/*.runtime.test.ts"],
    },
  }),
);
