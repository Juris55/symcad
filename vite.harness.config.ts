/**
 * Standalone Vite config for running the SymCad app-harness in a regular browser.
 * Usage:  npx vite --config vite.harness.config.ts
 */
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: resolve(__dirname),
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src/renderer'),
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  plugins: [react()],
  server: {
    port: 5199,
    open: false,
    // Unit tests and demo exports write generated files under .tmp/. Watching
    // them reloaded the open harness in the middle of browser checks and could
    // leave a pending symcadDebugOpen() promise unresolved. Only application
    // sources should invalidate the harness page.
    watch: {
      ignored: ['**/.tmp/**', '**/out/**', '**/dist/**', '**/docs/**', '**/demo/**', '**/tests/**', '**/scripts/**'],
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: { index: resolve(__dirname, '_app-harness.html') },
    },
  },
})
