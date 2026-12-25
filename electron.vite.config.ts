import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// Keep esbuild's scratch files inside the project. On Windows, deleting them
// from %LOCALAPPDATA%\Temp can be denied (antivirus, folder rights) and fails
// the build with "esbuild ... Access is denied".
const localTemp = resolve(__dirname, '.tmp')
mkdirSync(localTemp, { recursive: true })
process.env.TEMP = localTemp
process.env.TMP = localTemp

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts') } } },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } } },
  },
  renderer: {
    root: resolve(__dirname),
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'index.html') },
        // Keep the large libraries in their own chunks: the main chunk stays
        // smaller, so the renderer parses less code at startup and a version
        // update reuses the cached vendor chunks in the installer.
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) return 'three'
            if (id.includes('node_modules/react') || id.includes('node_modules/scheduler') || id.includes('node_modules/zustand')) return 'react'
            if (id.includes('node_modules')) return 'vendor'
            return undefined
          },
        },
      },
      // Electron 38 ships a current Chromium, so no downlevelling is needed.
      // Skipping the final esbuild pass also avoids a Windows temp-file cleanup
      // failure ("esbuild ... Access is denied") seen during minification.
      target: 'esnext',
      minify: 'esbuild',
      cssMinify: true,
      reportCompressedSize: false,
      chunkSizeWarningLimit: 2048,
    },
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer'), '@shared': resolve(__dirname, 'src/shared') } },
    plugins: [react()],
    define: {
      // A visible build stamp lets the shop confirm it opened the current build
      // instead of an older packaged copy.
      __BUILD_STAMP__: JSON.stringify(new Date().toISOString()),
    },
  },
})
