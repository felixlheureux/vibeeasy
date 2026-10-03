import { defineConfig } from "vitest/config";
import nativeConfig from "./vitest.sandbox-native.config.js";

export default defineConfig({
  ...nativeConfig,
  test: {
    ...nativeConfig.test,
    include: ["tests/runtime/native-egress/*.runtime.test.ts"],
  },
});
