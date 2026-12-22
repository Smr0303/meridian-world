import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative paths, so the built game runs from any folder (GitHub Pages serves it under /meridian-world/)
  server: { port: 5173, strictPort: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
