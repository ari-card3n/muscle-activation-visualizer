import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/muscle-activation-visualizer/',
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        guide: resolve(__dirname, 'guide.html'),
        practice: resolve(__dirname, 'practice.html'),
      },
    },
  },
})