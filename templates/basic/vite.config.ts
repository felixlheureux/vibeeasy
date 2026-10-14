import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      persistState: process.env.VIBEEASY_D1_PERSIST_PATH
        ? { path: process.env.VIBEEASY_D1_PERSIST_PATH }
        : true,
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src/client", import.meta.url)) },
  },
  server: { host: "0.0.0.0", port: 5173, strictPort: true, allowedHosts: true },
});
