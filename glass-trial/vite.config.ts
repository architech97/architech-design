import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))

// One ES module and one stylesheet for the Sagrada Família trial page.
// React and UI SDK are bundled; the static site has no package install of its own.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': resolve(here, 'src') },
  },
  build: {
    outDir: resolve(here, '../glass'),
    emptyOutDir: true,
    cssCodeSplit: false,
    sourcemap: false,
    modulePreload: false,
    rollupOptions: {
      input: resolve(here, 'src/main.tsx'),
      output: {
        format: 'es',
        entryFileNames: 'glass-trial.js',
        chunkFileNames: 'glass-trial-[name].js',
        assetFileNames: (info) => (info.names?.some((name) => name.endsWith('.css')) ? 'glass-trial.css' : 'glass-trial-[name][extname]'),
      },
    },
  },
})
