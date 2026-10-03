import { defineConfig } from "vitest/config";
import nativeConfig from "./vitest.sandbox-native.config.js";

export default defineConfig({
  ...nativeConfig,
  test: {
    ...nativeConfig.test,
    // Egress owns Docker only; it never reads databaseUrl.
    globalSetup: ["./tests/runtime/native-container-setup.ts"],
    include: ["tests/runtime/native-egress/*.runtime.test.ts"],
  },
});
