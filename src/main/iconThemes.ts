import { copyFile, mkdir, readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { ALL_ICON_COMMANDS, type IconCommandName, type IconThemeAsset } from '../shared/ipc'

const commandNames = new Set<IconCommandName>(ALL_ICON_COMMANDS)
const safeId = /^[a-z0-9][a-z0-9_-]{0,47}$/
const safeAssetName = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/
const reservedIds = new Set(['symcad', 'lucide'])
const maxSvgBytes = 128 * 1024

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

/** A validated pack: the icons plus the asset names it needs copied. */
export interface IconThemePack {
  id: string
  label: string
  icons: Partial<Record<IconCommandName, string>>
  assets: string[]
}

/**
 * Read and validate one pack folder. The folder name has to match `theme.json`
 * `id`, so an installed pack always keeps the id the app selects by.
 */
async function readIconThemePack(packPath: string, folderName: string): Promise<IconThemePack | null> {
  if (!safeId.test(folderName) || reservedIds.has(folderName)) return null
  try {
    const manifest = JSON.parse(await readFile(join(packPath, 'theme.json'), 'utf8')) as unknown
    const mapping = JSON.parse(await readFile(join(packPath, 'mapping.json'), 'utf8')) as unknown
    if (!isRecord(manifest) || !isRecord(mapping) || manifest.id !== folderName || manifest.version !== 1) return null
    if (typeof manifest.name !== 'string' || !manifest.name.trim() || manifest.name.length > 64) return null
    if (!Array.isArray(manifest.icons) || manifest.icons.length > 160) return null
    const listedIcons = new Set(manifest.icons.filter((icon): icon is string => typeof icon === 'string' && safeAssetName.test(icon)))
    const icons: Partial<Record<IconCommandName, string>> = {}
    const assets = new Set<string>()
    for (const [command, asset] of Object.entries(mapping)) {
      if (!commandNames.has(command as IconCommandName) || typeof asset !== 'string' || !safeAssetName.test(asset) || !listedIcons.has(asset)) continue
      const svg = await readFile(join(packPath, 'icons', `${asset}.svg`), 'utf8')
      if (Buffer.byteLength(svg, 'utf8') > maxSvgBytes || !/^\s*(?:<\?xml[^>]*>\s*)?<svg\b/i.test(svg)) continue
      icons[command as IconCommandName] = svg
      assets.add(asset)
    }
    if (Object.keys(icons).length < 3) return null
    return { id: folderName, label: manifest.name.trim(), icons, assets: [...assets] }
  } catch {
    return null
  }
}

export async function scanIconThemes(themeRoot: string): Promise<IconThemeAsset[]> {
  let folders
  try {
    folders = await readdir(themeRoot, { withFileTypes: true })
  } catch {
    return []
  }

  const themes: IconThemeAsset[] = []
  for (const folder of folders) {
    if (!folder.isDirectory()) continue
    const pack = await readIconThemePack(join(themeRoot, folder.name), folder.name)
    if (pack) themes.push({ id: pack.id, label: pack.label, icons: pack.icons })
  }
  return themes.sort((a, b) => a.label.localeCompare(b.label))
}

/**
 * Install a pack the user picked in Settings: validate it, then copy only the
 * manifest, the mapping and the SVGs it actually references into the writable
 * `icon-themes` folder. Re-importing the same id replaces those files, which is
 * how a pack gets updated.
 */
export async function importIconThemePack(sourceDir: string, targetRoot: string): Promise<IconThemePack> {
  let id = ''
  try {
    const manifest = JSON.parse(await readFile(join(sourceDir, 'theme.json'), 'utf8')) as { id?: unknown }
    id = typeof manifest.id === 'string' ? manifest.id : ''
  } catch {
    throw new Error('not-a-pack')
  }
  const pack = await readIconThemePack(sourceDir, id)
  if (!pack) throw new Error('not-a-pack')
  const destination = join(targetRoot, pack.id)
  try {
    await mkdir(join(destination, 'icons'), { recursive: true })
    await copyFile(join(sourceDir, 'theme.json'), join(destination, 'theme.json'))
    await copyFile(join(sourceDir, 'mapping.json'), join(destination, 'mapping.json'))
    for (const asset of pack.assets) {
      await copyFile(join(sourceDir, 'icons', `${asset}.svg`), join(destination, 'icons', `${asset}.svg`))
    }
  } catch {
    throw new Error('copy-failed')
  }
  return pack
}

/** Exposed for scripts/tests that want to validate a pack against the app. */
export async function iconThemeOk(packPath: string): Promise<boolean> {
  try {
    await stat(join(packPath, 'theme.json'))
    await stat(join(packPath, 'mapping.json'))
    return true
  } catch {
    return false
  }
}
