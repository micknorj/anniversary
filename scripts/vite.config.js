import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: fileURLToPath(new URL('../assets/public/', import.meta.url)),
  server: { host: '127.0.0.1' }
});
