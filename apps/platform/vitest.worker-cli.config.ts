import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

// Node drives pinned Wrangler CLI local-D1 operations, which spawn workerd.
// No Workers pool or PostgreSQL fixture is needed by this boundary.
export default mergeConfig(
  sharedConfig,
  defineConfig({
    test: { include: ["tests/runtime-node/*.runtime.test.ts"] },
  }),
);
