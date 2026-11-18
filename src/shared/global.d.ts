import type { SymCadBridge } from './ipc'

declare global {
  interface Window {
    symcad: SymCadBridge
  }
}

export {}
