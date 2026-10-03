import { defineConfig } from "vitest/config";
import { nativeContainerFixture } from "./tests/runtime/native-config.js";

const { plugins, nativeImage } = nativeContainerFixture();

export default defineConfig({
  plugins,
  test: {
    globalSetup: ["./tests/runtime/native-container-setup.ts"],
    provide: { nativeImage },
    include: ["tests/runtime/native-egress/*.runtime.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    retry: 0,
  },
});
