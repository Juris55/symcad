import type { SymCadBridge } from './ipc'

declare global {
  interface Window {
    symcad: SymCadBridge
  }
  /** Renderer build time, injected by electron.vite.config.ts. */
  const __BUILD_STAMP__: string
}

export {}
