import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tests/config/**/*.test.ts",
      "tests/cloud/**/*.test.ts",
      "tests/*.test.ts",
    ],
    exclude: ["**/*.cloud.test.ts", "**/*.runtime.test.ts"],
  },
});
