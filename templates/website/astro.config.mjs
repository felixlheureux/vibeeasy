import cloudflare from "@astrojs/cloudflare";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, sessionDrivers } from "astro/config";

// The platform supplies this build-only coordinate. Never infer it from a request
// or a Working hostname, or load a customer .env file to choose public identity.
const site = process.env.VIBEEASY_PUBLIC_URL || undefined;

export default defineConfig({
  output: "static",
  site,
  trailingSlash: "ignore",
  adapter: cloudflare({
    imageService: "compile",
    prerenderEnvironment: "node",
  }),
  // No session feature or KV requirement in this baseline.
  session: { driver: sessionDrivers.memory() },
  integrations: site ? [sitemap()] : [],
  server: { host: "0.0.0.0", port: 5173 },
  vite: {
    plugins: [tailwindcss()],
    server: { strictPort: true },
  },
});
