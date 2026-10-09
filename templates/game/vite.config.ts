import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";
import { workingAppBridge } from "./working-app-bridge";

export default defineConfig({
  plugins: [
    workingAppBridge(process.env.VIBEEASY_DASHBOARD_ORIGIN),
    cloudflare({
      persistState: process.env.VIBEEASY_D1_PERSIST_PATH
        ? { path: process.env.VIBEEASY_D1_PERSIST_PATH }
        : true,
    }),
  ],
  server: { host: "0.0.0.0", port: 5173, strictPort: true, allowedHosts: true },
});
