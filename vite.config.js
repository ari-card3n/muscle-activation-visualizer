import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/muscle-activation-visualizer/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        atlas: resolve(__dirname, 'atlas.html'),
        practice: resolve(__dirname, 'practice.html'),
      },
    },
  },
})