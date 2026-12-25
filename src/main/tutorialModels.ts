import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TRUCK_MODEL_FILES, tutorialModelAssetName, tutorialModelUrl, type TutorialModelResult } from '../shared/ipc'

export { TRUCK_MODEL_FILES, TRUCK_RELEASE_REPO, tutorialModelAssetName, tutorialModelUrl } from '../shared/ipc'

/**
 * Tutorial model files are not shipped inside the app package. They live as
 * assets on the download repository's GitHub release and are fetched the first
 * time the user inserts the model. The bytes are cached in the user profile, so
 * later inserts work offline.
 */
export type { TutorialModelResult }

export interface LoadTutorialModelOptions {
  /** Part name from `TRUCK_MODEL_FILES`; anything else is rejected. */
  file: string
  /** App version, used to pick the matching release tag (without `v`). */
  version: string
  /** Cache folder, usually `<userData>/models/truck`. */
  cacheDir: string
  /** Folder with the source STL files when running unpackaged (development). */
  localDir?: string
  /** Override the download base URL (mirror or test server). */
  baseUrl?: string
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>
  /** Download timeout in milliseconds; defaults to two minutes. */
  timeoutMs?: number
}


function readBytes(path: string): Buffer | null {
  try {
    if (!existsSync(path)) return null
    const bytes = readFileSync(path)
    return bytes.byteLength > 0 ? bytes : null
  } catch {
    return null
  }
}

/**
 * Return one tutorial model part as base64. Check order:
 * 1. the user cache (offline after the first download),
 * 2. the source folder in development builds,
 * 3. the release asset, which is then written to the cache.
 */
export async function loadTutorialModel(options: LoadTutorialModelOptions): Promise<TutorialModelResult> {
  if (!(TRUCK_MODEL_FILES as readonly string[]).includes(options.file)) {
    return { ok: false, error: 'unknown-model' }
  }
  const assetName = tutorialModelAssetName(options.file)
  const cacheFile = join(options.cacheDir, assetName)
  const cached = readBytes(cacheFile)
  if (cached) return { ok: true, dataBase64: cached.toString('base64'), source: 'cache' }

  if (options.localDir) {
    const local = readBytes(join(options.localDir, `${options.file}.stl`))
    if (local) return { ok: true, dataBase64: local.toString('base64'), source: 'local' }
  }

  try {
    const url = tutorialModelUrl(options.file, options.version, options.baseUrl)
    const fetchImpl = options.fetchImpl ?? ((target, init) => fetch(target, init))
    const timeoutMs = options.timeoutMs ?? 120_000
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': 'SymCad-tutorial-models' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) return { ok: false, error: `http-${response.status}` }
    const bytes = Buffer.from(await response.arrayBuffer())
    if (!bytes.byteLength) return { ok: false, error: 'empty-file' }
    try {
      mkdirSync(options.cacheDir, { recursive: true })
      const temporary = `${cacheFile}.part`
      writeFileSync(temporary, bytes)
      renameSync(temporary, cacheFile)
    } catch {
      // The bytes are still usable for this insert even when the cache write fails.
    }
    return { ok: true, dataBase64: bytes.toString('base64'), source: 'download' }
  } catch (error) {
    const message = String((error as Error)?.message ?? error)
    return { ok: false, error: message.slice(0, 200) }
  }
}
