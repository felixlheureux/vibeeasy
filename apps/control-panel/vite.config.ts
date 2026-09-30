import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    cloudflare({
      configPath:
        process.env.VIBEEASY_ENVIRONMENT === "development"
          ? "./wrangler.generated.jsonc"
          : "./wrangler.jsonc",
    }),
  ],
});
