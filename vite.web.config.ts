import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Browser build of the renderer. It uses the same entry as Electron; the
// renderer installs `webBridge.ts` when no Electron preload is present.
const localTemp = resolve(__dirname, '.tmp')
mkdirSync(localTemp, { recursive: true })
process.env.TEMP = localTemp
process.env.TMP = localTemp

export default defineConfig({
  root: resolve(__dirname),
  plugins: [react()],
  resolve: { alias: { '@': resolve(__dirname, 'src/renderer'), '@shared': resolve(__dirname, 'src/shared') } },
  define: {
    __BUILD_STAMP__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
    target: 'esnext',
    minify: 'esbuild',
    cssMinify: true,
    reportCompressedSize: false,
    chunkSizeWarningLimit: 2048,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) return 'three'
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler') || id.includes('node_modules/zustand')) return 'react'
          if (id.includes('node_modules')) return 'vendor'
          return undefined
        },
      },
    },
  },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
})
