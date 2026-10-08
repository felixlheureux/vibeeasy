import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { workingAppBridge } from "./working-app-bridge";

export default defineConfig(({ command }) => {
  const appOrigin =
    command === "serve" ? process.env.VIBEEASY_APP_ORIGIN : undefined;
  if (command === "serve" && !appOrigin)
    throw new Error("VIBEEASY_APP_ORIGIN is required");
  return {
    plugins: [
      workingAppBridge(process.env.VIBEEASY_DASHBOARD_ORIGIN),
      tanstackRouter({
        target: "react",
        autoCodeSplitting: true,
        routesDirectory: "./src/client/routes",
        generatedRouteTree: "./src/client/routeTree.gen.ts",
      }),
      react(),
      tailwindcss(),
      cloudflare({
        config: appOrigin
          ? {
              vars: {
                VIBEEASY_APP_ORIGIN: appOrigin,
                ...(process.env.VIBEEASY_INTERNAL_ACCOUNTS
                  ? {
                      VIBEEASY_INTERNAL_ACCOUNTS:
                        process.env.VIBEEASY_INTERNAL_ACCOUNTS,
                    }
                  : {}),
              },
            }
          : undefined,
        persistState: process.env.VIBEEASY_D1_PERSIST_PATH
          ? { path: process.env.VIBEEASY_D1_PERSIST_PATH }
          : true,
      }),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src/client", import.meta.url)) },
    },
    server: {
      host: "0.0.0.0",
      port: 5173,
      strictPort: true,
      allowedHosts: true,
    },
  };
});
