import { defineConfig, mergeConfig } from "vitest/config";
import type {} from "./apps/platform/tests/integration/support/integration-setup.js";
import { d1ProviderTestConfig } from "./tests/cloud/config.js";
import sharedConfig from "./vitest.shared.js";

// Failing preflight, never a conditional skip or ambient operator credential.
d1ProviderTestConfig();
export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: {
      include: [
        "tests/provider/production-d1*.provider.test.ts",
        "tests/provider/production-candidate.provider.test.ts",
      ],
      globalSetup: [
        "./apps/platform/tests/integration/support/integration-setup.ts",
      ],
      testTimeout: 60_000,
      hookTimeout: 30_000,
    },
  }),
);
