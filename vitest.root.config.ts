import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "./vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: [
        "tests/config/**/*.test.ts",
        "tests/cloud/**/*.test.ts",
        "tests/*.test.ts",
      ],
      exclude: [
        "**/*.cloud.test.ts",
        "**/*.runtime.test.ts",
        "tests/mcp-instructions.test.ts",
      ],
    },
  }),
);
