import { fileURLToPath, URL } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import {
  assertDashboardDevelopmentSelection,
  buildDashboardSentryConfig,
  dashboardDevelopmentProfile,
  getDerivedCoordinates,
  getEnvironmentConfig,
} from "@vibeeasy/config";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  const configSelection = process.env.VIBEEASY_DASHBOARD_CONFIG;
  if (command === "serve" && configSelection === "deploy")
    throw new Error(
      "Deployment dashboard configuration cannot be served locally",
    );
  const selected =
    command === "serve"
      ? dashboardDevelopmentProfile(
          assertDashboardDevelopmentSelection(
            configSelection ?? "local",
            process.env,
          ),
        )
      : undefined;
  if (command === "build" && configSelection && configSelection !== "deploy")
    throw new Error(
      "Dashboard builds use base or explicit deployment configuration",
    );
  const sentry = buildDashboardSentryConfig(
    process.env,
    configSelection === "deploy",
  );
  return {
    envDir: false,
    build: { sourcemap: configSelection === "deploy" ? "hidden" : false },
    define: {
      __VIBEEASY_SENTRY_CONFIG__: JSON.stringify(sentry),
      __VIBEEASY_SENTRY_INGESTION__: JSON.stringify(sentry.ingestion),
      __VIBEEASY_PREVIEW_BASE_HOST__: JSON.stringify(
        getEnvironmentConfig(
          configSelection === "deploy" || configSelection === "cloud"
            ? "development"
            : "local",
        ).previewDomain,
      ),
      __VIBEEASY_PREVIEW_HOST_PREFIX__: JSON.stringify(
        getEnvironmentConfig(
          configSelection === "deploy" || configSelection === "cloud"
            ? "development"
            : "local",
        ).previewHostPrefix,
      ),
      __VIBEEASY_MCP_RESOURCE_URL__: JSON.stringify(
        getDerivedCoordinates(
          getEnvironmentConfig(
            configSelection === "deploy" || configSelection === "cloud"
              ? "development"
              : "local",
          ),
        ).mcpResourceUrl,
      ),
    },
    ...(selected
      ? {
          server: {
            host: selected.host,
            port: selected.port,
            strictPort: true,
          },
        }
      : {}),
    // Worker-only codecs are discovered on click otherwise, causing a dev-page
    // reload that tears down the user's first private download.
    optimizeDeps: {
      include: ["@zip.js/zip.js/lib/zip-core.js", "fzstd", "it-tar"],
    },
    plugins: [
      {
        name: "exclude-offline-design-reference",
        apply: "build",
        load(id) {
          if (id.replaceAll("\\", "/").includes("/design-reference/")) {
            this.error(
              "Offline design reference must not enter a product build",
            );
          }
        },
      },
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      tailwindcss(),
      react(),
      cloudflare({
        configPath:
          configSelection === "deploy"
            ? "./wrangler.generated.jsonc"
            : configSelection === "cloud"
              ? "./wrangler.cloud-local.jsonc"
              : "./wrangler.jsonc",
      }),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
  };
});
