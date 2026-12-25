/**
 * Shared loader for the embedded Rust/WASM kernels.
 *
 * The binaries are stored as base64 strings in generated TypeScript files.
 * Electron loads the page from `file://`, where `fetch` of a `.wasm` asset does
 * not work, so an inline module is the simplest way to load the same code in
 * Electron, in Vite builds and in Node tests. Loading is async; when it fails,
 * callers must fall back to their TypeScript implementation.
 */
/** Exports shared by every kernel crate: linear memory and the allocator pair. */
export interface WasmMemoryExports {
  memory: WebAssembly.Memory
  symcad_alloc(bytes: number): number
  symcad_free(pointer: number, bytes: number): void
}

/** Run `body` with an allocator; every buffer is freed afterwards. */
export function withWasmBuffers<T>(exports: WasmMemoryExports, body: (alloc: (bytes: number) => number) => T): T {
  const allocations: Array<{ pointer: number; bytes: number }> = []
  const alloc = (bytes: number): number => {
    const size = Math.max(8, bytes)
    const pointer = exports.symcad_alloc(size)
    if (!pointer) throw new Error('WASM kernel is out of memory')
    allocations.push({ pointer, bytes: size })
    return pointer
  }
  try {
    return body(alloc)
  } finally {
    for (const entry of allocations) exports.symcad_free(entry.pointer, entry.bytes)
  }
}

export interface WasmKernelHandle<K> {
  /** Compile the module once. Resolves to null when WASM is unavailable. */
  init(): Promise<K | null>
  /** The kernel if `init` has finished, otherwise null. */
  get(): K | null
  /** Drop the active kernel so the next call uses the TypeScript reference path. */
  reset(): void
}

function decodeBase64(text: string): Uint8Array {
  const scope = globalThis as {
    atob?: (data: string) => string
    Buffer?: { from: (data: string, encoding: string) => Uint8Array }
  }
  if (typeof scope.atob === 'function') {
    const binary = scope.atob(text)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes
  }
  if (scope.Buffer) return new Uint8Array(scope.Buffer.from(text, 'base64'))
  throw new Error('No base64 decoder is available')
}

export function createWasmKernel<K>(
  label: string,
  base64: string,
  create: (exports: WebAssembly.Exports) => K,
): WasmKernelHandle<K> {
  let promise: Promise<K | null> | null = null
  let active: K | null = null
  return {
    init() {
      if (!promise) {
        promise = (async () => {
          try {
            const module = await WebAssembly.compile(decodeBase64(base64))
            const instance = await WebAssembly.instantiate(module, {})
            active = create(instance.exports)
            return active
          } catch (error) {
            console.warn(`${label} is not available; the TypeScript path will be used.`, error)
            promise = null
            return null
          }
        })()
      }
      return promise
    },
    get() {
      return active
    },
    reset() {
      active = null
      promise = null
    },
  }
}
