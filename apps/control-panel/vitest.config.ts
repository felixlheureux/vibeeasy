import { fileURLToPath, URL } from "node:url";
import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import react from "@vitejs/plugin-react";
import { defineConfig, mergeConfig } from "vitest/config";
import sharedConfig from "../../vitest.shared.js";

export default mergeConfig(
  sharedConfig,
  defineConfig({
    define: {
      __VIBEEASY_SENTRY_CONFIG__: JSON.stringify({
        dsn: "",
        release: "local",
        environment: "local",
        ingestion: "",
      }),
      __VIBEEASY_SENTRY_INGESTION__: JSON.stringify(""),
      __VIBEEASY_PREVIEW_BASE_HOST__: JSON.stringify(
        getEnvironmentConfig("development").previewDomain,
      ),
      __VIBEEASY_PREVIEW_HOST_PREFIX__: JSON.stringify(
        getEnvironmentConfig("development").previewHostPrefix,
      ),
      __VIBEEASY_MCP_RESOURCE_URL__: JSON.stringify(
        getDerivedCoordinates(getEnvironmentConfig("development"))
          .mcpResourceUrl,
      ),
    },
    plugins: [react()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "worker",
            include: ["src/**/*.test.ts", "test/**/*.test.ts"],
            environment: "node",
          },
        },
        {
          extends: true,
          test: {
            name: "ui",
            setupFiles: [
              fileURLToPath(new URL("./test/setup.ts", import.meta.url)),
            ],
            include: ["src/**/*.test.tsx"],
            environment: "jsdom",
            environmentOptions: { jsdom: { url: "http://localhost:3000/" } },
          },
        },
      ],
    },
  }),
);
