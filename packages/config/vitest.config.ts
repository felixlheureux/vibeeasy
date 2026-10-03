import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
      exclude: ["**/*.integration.test.ts", "**/*.runtime.test.ts"],
    },
  }),
);
