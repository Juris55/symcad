import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  loadTutorialModel,
  tutorialModelAssetName,
  tutorialModelUrl,
  TRUCK_MODEL_FILES,
} from '../src/main/tutorialModels'

const folders: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'symcad-models-'))
  folders.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const okResponse = (bytes: Uint8Array) => new Response(bytes, { status: 200 })

describe('downloadable tutorial model', () => {
  it('builds the release asset name and URL', () => {
    expect(tutorialModelAssetName('wheel-0')).toBe('model-truck-wheel-0.stl')
    expect(tutorialModelUrl('body', '0.13.77')).toBe(
      'https://github.com/Juris55/symcad-downloads/releases/download/v0.13.77/model-truck-body.stl',
    )
    expect(tutorialModelUrl('body', '0.13.77', 'https://example.test/models/')).toBe(
      'https://example.test/models/model-truck-body.stl',
    )
    expect(TRUCK_MODEL_FILES).toContain('antennas')
  })

  it('rejects a part name that is not part of the model', async () => {
    const result = await loadTutorialModel({ file: '../secret', version: '1.0.0', cacheDir: tempDir() })
    expect(result).toEqual({ ok: false, error: 'unknown-model' })
  })

  it('reads the development folder without a download', async () => {
    const localDir = tempDir()
    const bytes = new Uint8Array([1, 2, 3, 4])
    const cacheDir = join(tempDir(), 'cache')
    const { writeFileSync } = await import('node:fs')
    writeFileSync(join(localDir, 'body.stl'), bytes)
    let fetched = false
    const result = await loadTutorialModel({
      file: 'body',
      version: '1.0.0',
      cacheDir,
      localDir,
      fetchImpl: async () => { fetched = true; return okResponse(new Uint8Array()) },
    })
    expect(fetched).toBe(false)
    expect(result.ok).toBe(true)
    expect(result.source).toBe('local')
    expect(Array.from(Buffer.from(result.dataBase64!, 'base64'))).toEqual([1, 2, 3, 4])
  })

  it('downloads from the release, writes the cache and serves the next insert offline', async () => {
    const cacheDir = join(tempDir(), 'cache')
    const bytes = new Uint8Array(1024).fill(7)
    const urls: string[] = []
    const first = await loadTutorialModel({
      file: 'wheel-1',
      version: '0.13.77',
      cacheDir,
      fetchImpl: async (url) => { urls.push(url); return okResponse(bytes) },
    })
    expect(first.ok).toBe(true)
    expect(first.source).toBe('download')
    expect(Buffer.from(first.dataBase64!, 'base64').byteLength).toBe(1024)
    expect(urls).toEqual([
      'https://github.com/Juris55/symcad-downloads/releases/download/v0.13.77/model-truck-wheel-1.stl',
    ])
    expect(existsSync(join(cacheDir, 'model-truck-wheel-1.stl'))).toBe(true)

    let called = false
    const second = await loadTutorialModel({
      file: 'wheel-1',
      version: '0.13.77',
      cacheDir,
      fetchImpl: async () => { called = true; return okResponse(new Uint8Array()) },
    })
    expect(called).toBe(false)
    expect(second.ok).toBe(true)
    expect(second.source).toBe('cache')
    expect(readFileSync(join(cacheDir, 'model-truck-wheel-1.stl')).byteLength).toBe(1024)
  })

  it('reports a failed download instead of returning empty bytes', async () => {
    const cacheDir = join(tempDir(), 'cache')
    const missing = await loadTutorialModel({
      file: 'body',
      version: '0.13.77',
      cacheDir,
      fetchImpl: async () => new Response('not found', { status: 404 }),
    })
    expect(missing).toEqual({ ok: false, error: 'http-404' })

    const broken = await loadTutorialModel({
      file: 'body',
      version: '0.13.77',
      cacheDir,
      fetchImpl: async () => { throw new Error('offline') },
    })
    expect(broken.ok).toBe(false)
    expect(broken.error).toContain('offline')
  })
})
