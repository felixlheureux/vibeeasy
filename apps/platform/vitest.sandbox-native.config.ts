import { defineConfig } from "vitest/config";
import { nativeTestConfig } from "./tests/runtime/native-test-config.js";

const config = nativeTestConfig();
export default defineConfig({
  ...config,
  test: {
    ...config.test,
    include: [
      "tests/runtime/native/{game-template,website-template,basic-template,local-app-auth,cancellation,command-ownership,command-lifecycle,development-db,io,network,playwright,project-sandbox,source-backups,source-capture,checkpoint-continuity,lease-settlement,stale-caller,source-only-preparation}.runtime.test.ts",
    ],
  },
});
