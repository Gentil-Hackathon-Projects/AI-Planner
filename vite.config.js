import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { aiApiPlugin } from './server/vitePlugin.js';

export default defineConfig({
  plugins: [vue(), aiApiPlugin()],
  publicDir: false,
  build: { target: 'esnext' },
});
