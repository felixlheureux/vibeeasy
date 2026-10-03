import { defineConfig } from "vitest/config";

// Ordinary Node/jsdom policy. Turbo admits two tasks; each Vitest invocation
// shares two workers across its projects rather than sizing a pool to the host.
// Runtime/native lanes own their separate resource policy.
export default defineConfig({
  test: {
    pool: "forks",
    maxWorkers: 2,
    fileParallelism: true,
    isolate: true,
    clearMocks: true,
    restoreMocks: true,
    retry: 0,
    reporters: ["default"],
    // Preserve Vitest 4's deterministic Node deadlines, not provider budgets.
    testTimeout: 5_000,
    hookTimeout: 10_000,
    teardownTimeout: 10_000,
  },
});
