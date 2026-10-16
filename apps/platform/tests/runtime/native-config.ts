import { cloudflareTest } from "@cloudflare/vitest-plugin";
import {
  nativeDockerHost,
  prepareNativeImage,
} from "./native-container-setup.js";

// Only image/container ownership is shared. Each lane owns its setup and data.
export function nativeContainerFixture(offline = false, imageBase?: string) {
  const nativeImage = prepareNativeImage(imageBase);
  return {
    plugins: [
      cloudflareTest({
        main: offline
          ? "./tests/runtime/project-sandbox-offline-worker.ts"
          : "./tests/runtime/project-sandbox-worker.ts",
        miniflare: {
          containerEngine: nativeDockerHost(),
          compatibilityDate: "2026-09-21",
          compatibilityFlags: ["nodejs_compat", "enable_request_signal"],
          bindings: { SANDBOX_SLEEP_AFTER: "2s" },
          r2Buckets: ["DEVELOPMENT_SOURCE_BACKUPS", "DEVELOPMENT_DB_SNAPSHOTS"],
          durableObjects: {
            PROJECT_MAINTENANCE: {
              className: "ProjectMaintenance",
              useSQLite: true,
            },
            PROJECT_COORDINATOR: {
              className: "ProjectCoordinator",
              useSQLite: true,
            },
            PROJECT_SANDBOX: {
              className: "ProjectSandbox",
              useSQLite: true,
              container: {
                images: [{ name: "project", image: nativeImage }],
              },
            },
          },
        },
      }),
    ],
    nativeImage,
  };
}
