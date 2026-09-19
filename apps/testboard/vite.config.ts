import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig(({ command }) => ({
  plugins: [react(), ...(command === 'serve' ? [cloudflare({
    configPath: resolve(__dirname, 'wrangler.jsonc'),
    persistState: { path: process.env.VIBEEASY_PREVIEW_DATA_DIR || resolve(__dirname, '.data') },
  })] : [])],
  base: process.env.VIBEEASY_PREVIEW_BASE || '/',
  server: { strictPort: true },
  root: resolve(__dirname, 'src/client'),
  build: {
    outDir: resolve(__dirname, 'dist/assets'),
    emptyOutDir: true,
  },
}));
