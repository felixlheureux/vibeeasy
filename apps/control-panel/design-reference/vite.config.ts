import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { getDerivedCoordinates, getEnvironmentConfig } from "@vibeeasy/config";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Deliberately independent of the dashboard's Router/Cloudflare/session graph.
export default defineConfig({
  root: fileURLToPath(new URL("./", import.meta.url)),
  publicDir: false,
  define: {
    __VIBEEASY_SENTRY_CONFIG__: JSON.stringify({
      dsn: "",
      release: "local",
      environment: "local",
      ingestion: "",
    }),
    __VIBEEASY_SENTRY_INGESTION__: JSON.stringify(""),
    __VIBEEASY_PREVIEW_BASE_HOST__: JSON.stringify(
      getEnvironmentConfig("local").previewDomain,
    ),
    __VIBEEASY_PREVIEW_HOST_PREFIX__: JSON.stringify(
      getEnvironmentConfig("local").previewHostPrefix,
    ),
    __VIBEEASY_MCP_RESOURCE_URL__: JSON.stringify(
      getDerivedCoordinates(getEnvironmentConfig("local")).mcpResourceUrl,
    ),
  },
  envDir: false,
  cacheDir: "../node_modules/.vite-design-reference",
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
  },
  server: { host: "127.0.0.1", port: 5174, strictPort: true },
});
