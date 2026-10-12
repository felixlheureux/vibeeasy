import { defineConfig } from "vitest/config";
import { nativeTestConfig } from "./tests/runtime/native-test-config.js";

const config = nativeTestConfig();
export default defineConfig({
  ...config,
  test: {
    ...config.test,
    globalSetup: [
      "./tests/runtime/native-container-setup.ts",
      "./tests/integration/support/integration-setup.ts",
    ],
    include: [
      "tests/runtime/native/{checkpoint-continuity,lease-settlement,stale-caller}.runtime.test.ts",
    ],
  },
});
