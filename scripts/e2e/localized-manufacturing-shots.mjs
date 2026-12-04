import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/**
 * Localized screenshots for the Production manual chapters.
 *
 * Every chapter of the manufacturing manual gets a real capture of the built
 * app in the reader's own language: the part presets, the left/right doors and
 * sides, the plinth and shelves, the width/height/thickness fields, the
 * simulation with the process picker and the pre-G-code check, the laser,
 * nesting, settings and the extended tools. English copies are written as the
 * static fallbacks too.
 */
const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const only = new Set((process.env.SYMCAD_MFG_SHOTS ?? '').split(',').map((value) => value.trim()).filter(Boolean))
const want = (name) => only.size === 0 || only.has(name)

const SHOTS = ['overview', 'flow', 'parts', 'part3d', 'sides', 'doors', 'shelves', 'height', 'joinery', 'sim', 'gate', 'laser', 'nesting', 'settings', 'projects', 'edit', 'hardware', 'furniture3d', 'split', 'split3d', 'labels', 'qr', 'extended',
  'mfg-catalog', 'mfg-materials', 'mfg-fittings', 'mfg-part-ops', 'mfg-cutlayout', 'settings-updates',
  'adv-overview', 'adv-exchange', 'adv-drawings', 'adv-kinematics', 'adv-fea', 'adv-standards', 'adv-fits', 'adv-ai',
  'adv-config', 'adv-surface', 'adv-script', 'adv-history', 'adv-tnp']

const setLanguage = (client, language) => client.evaluate(`(() => {
  const select = document.querySelector('.start-nav-language select')
  if (!select) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(select, ${JSON.stringify(language)})
  select.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const enterWorkspace = async (client) => {
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
  await sleep(900)
}

const openManufacturing = async (client) => {
  await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
  await sleep(450)
  await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
  await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
  await sleep(900)
}

const openDialogTab = async (client, key) => {
  await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')?.click()`)
  await sleep(650)
}

const setPreset = async (client, id) => {
  const result = await client.evaluate(`(() => {
    const select = document.querySelector('[role="dialog"] [data-tab-pane="active"] select')
    if (!select) return { ok: false }
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(id)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: select.value === ${JSON.stringify(id)}, options: [...select.options].map((o) => o.value) }
  })()`)
  await sleep(700)
  return result
}

const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(700)
  return ok
}

const scrollPane = async (client, top) => {
  await client.evaluate(`(() => {
    const pane = document.querySelector('[role="dialog"] [data-tab-pane]')
    const container = pane?.parentElement
    if (container) container.scrollTop = ${Number(top)}
    return container ? container.scrollTop : -1
  })()`)
  await sleep(350)
}

/** Crop to the dialog panel so the figure reads as a UI card, not a desktop. */
const shot = async (client, language, name) => {
  if (!want(name)) return
  const rect = await client.evaluate(`(() => {
    const panel = document.querySelector('[role="dialog"] > div')
    if (!panel) return null
    const box = panel.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no dialog panel for ' + name)
  const result = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 },
  })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-mfg-${name}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `mfg-${name}.png`), buffer)
  log(language, 'shot', name, `${buffer.length} bytes`)
}

/** Full-window capture, used for the machined part in the 3D view. */
const viewShot = async (client, language, name) => {
  if (!want(name)) return
  // Frame the new body: the import lands at the same camera, and a close-up
  // would hide the bores the capture is meant to show.
  await client.evaluate("document.querySelector('canvas')?.click()")
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, nativeVirtualKeyCode: 70 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70, nativeVirtualKeyCode: 70 })
  await sleep(1500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-mfg-${name}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `mfg-${name}.png`), buffer)
  log(language, 'view shot', name, `${buffer.length} bytes`)
}

/** Crop to one element, used for the label and its QR code. */
const elementShot = async (client, language, name, selector) => {
  if (!want(name)) return
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: Math.min(window.innerWidth, box.width + 8), height: Math.min(window.innerHeight, box.height + 8) }
  })()`)
  if (!rect) throw new Error('no element for ' + name)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-mfg-${name}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `mfg-${name}.png`), buffer)
  log(language, 'element shot', name, `${buffer.length} bytes`)
}

/** Save one screenshot under its own tutorial image key (adv-*, mfg-*, settings-*). */
const writeImage = (language, key, buffer) => {
  writeFileSync(join(dir, `loc-${language}-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `${key}.png`), buffer)
  log(language, 'shot', key, `${buffer.length} bytes`)
}

/** Capture the whole open dialog as the figure for `key`. */
const dialogKeyShot = async (client, language, key) => {
  if (!want(key)) return
  const rect = await client.evaluate(`(() => {
    const panel = document.querySelector('[role="dialog"] > div, [role="dialog"] > section')
    if (!panel) return null
    const box = panel.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no dialog panel for ' + key)
  const result = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 },
  })
  writeImage(language, key, Buffer.from(result.data, 'base64'))
}

/** Capture one card/element as the figure for `key`. */
const elementKeyShot = async (client, language, key, selector) => {
  if (!want(key)) return
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no element for ' + key)
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  writeImage(language, key, Buffer.from(result.data, 'base64'))
}

/** Full-window capture under an arbitrary tutorial image key. */
const windowKeyShot = async (client, language, key) => {
  if (!want(key)) return
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeImage(language, key, Buffer.from(result.data, 'base64'))
}

/** Crop to the 3D review card inside the project dialog. */
const furnitureShot = async (client, language, name) => {
  if (!want(name)) return
  await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'center' })`)
  await sleep(800)
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('[data-preview-canvas]')
    if (!el) return null
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: Math.min(window.innerWidth, box.width + 8), height: Math.min(window.innerHeight, box.height + 8) }
  })()`)
  if (!rect) throw new Error('no furniture card for ' + name)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-mfg-${name}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `mfg-${name}.png`), buffer)
  log(language, 'furniture shot', name, `${buffer.length} bytes`)
}

/** Hide the dialog for one frame and photograph the 3D view behind it. */
const hiddenShot = async (client, language, name) => {
  if (!want(name)) return
  const previous = await client.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) return null
    const value = dialog.style.display
    dialog.style.display = 'none'
    return value
  })()`)
  await sleep(1100)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-mfg-${name}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `mfg-${name}.png`), buffer)
  await client.evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    if (dialog) dialog.style.display = ${JSON.stringify(previous ?? '')}
  })()`)
  await sleep(500)
  log(language, 'hidden shot', name, `${buffer.length} bytes`)
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9700 + index
  let client
  let child
  try {
    const one = await launch(port, `mfg-manual-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    if (!(await setLanguage(client, language))) throw new Error('language select not found')
    await sleep(900)
    await enterWorkspace(client)
    // Overview of where the advanced tools live: the Tools ribbon, before any
    // dialog is open. Captured early so it is not a copy of the split 3D view.
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(700)
    await windowKeyShot(client, language, 'adv-overview')
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(300)
    await openManufacturing(client)

    // Furniture chapters: the default cabinet side, then the mirrored parts.
    await openDialogTab(client, 'furniture')
    await scrollPane(client, 0)
    await shot(client, language, 'overview')

    const presets = await setPreset(client, 'sideLeft')
    log(language, 'preset sideLeft', JSON.stringify(presets).slice(0, 120))
    await scrollPane(client, 40)
    await shot(client, language, 'sides')

    await setPreset(client, 'doorLeft')
    await scrollPane(client, 0)
    await shot(client, language, 'doors')

    await setPreset(client, 'shelfTop')
    await scrollPane(client, 0)
    await shot(client, language, 'shelves')

    await setPreset(client, 'plinth')
    await scrollPane(client, 0)
    await shot(client, language, 'height')

    await setPreset(client, 'door')
    await scrollPane(client, 260)
    await shot(client, language, 'joinery')

    await scrollPane(client, 0)
    await shot(client, language, 'parts')

    // Create a real machined body so the laser and nesting tabs have geometry
    // and the 3D view shows the bores and grooves, not an empty plate.
    await setPreset(client, 'shelfTop')
    await click(client, '[data-furn-part]')
    await sleep(2600)

    // Show the machined panel in the 3D view: bores, groove and dowels are real
    // geometry, not a plain box.
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)
    await sleep(1400)
    await viewShot(client, language, 'part3d')
    await openManufacturing(client)

    await openDialogTab(client, 'furniture')
    await setPreset(client, 'door')
    await click(client, '[data-furn-build]')
    await scrollPane(client, 420)
    await shot(client, language, 'flow')

    // Simulation: build the timeline, play a few steps, then check the process
    // filter and the pre-export gate.
    await openDialogTab(client, 'simulation')
    await scrollPane(client, 0)
    await client.evaluate(`(() => {
      const selects = [...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] select')]
      const speed = selects[2]
      if (!speed) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(speed, '8')
      speed.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(500)
    await click(client, '[data-sim-play]')
    await sleep(5600)
    await click(client, '[data-sim-play]')
    await shot(client, language, 'sim')

    await client.evaluate(`(() => {
      const select = document.querySelector('[data-sim-process]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'drill')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    await click(client, '[data-sim-checked]')
    await shot(client, language, 'gate')

    // Laser, nesting and settings share the same dialog. Return to the shelf
    // that was actually created so the laser plan carries its joinery holes.
    await openDialogTab(client, 'furniture')
    await setPreset(client, 'shelfTop')
    await openDialogTab(client, 'laser')
    await click(client, '[data-laser-plan]')
    await sleep(1000)
    await scrollPane(client, 210)
    await shot(client, language, 'laser')

    await openDialogTab(client, 'nesting')
    await scrollPane(client, 0)
    await shot(client, language, 'nesting')

    await openDialogTab(client, 'settings')
    await scrollPane(client, 0)
    await shot(client, language, 'settings')

    // Whole furniture project: create the piece, split it into machined parts
    // and photograph the printed label with its QR code.
    await openDialogTab(client, 'project')
    await scrollPane(client, 0)
    await elementKeyShot(client, language, 'mfg-catalog', '[data-furniture-catalog]')
    await client.evaluate(`(() => {
      const select = document.querySelector('[role="dialog"] [data-project-kind]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'kitchen')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(800)
    await click(client, '[data-project-create]')
    await sleep(2200)
    // Show the finished piece in the 3D review, not only the option fields:
    // this is the picture the chapter "Ready furniture projects" talks about.
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'center' })`)
    await sleep(900)
    await shot(client, language, 'projects')
    await client.evaluate(`document.querySelector('[data-project-material]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    await dialogKeyShot(client, language, 'mfg-materials')
    await client.evaluate(`document.querySelector('[data-hardware-options]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    await shot(client, language, 'hardware')
    // The branded fittings catalogue: keep exactly one neat shop fitting in the
    // picture (a previous run may have left rows in the test profile). Delete
    // them one by one so React commits each removal before the next click.
    for (let guard = 0; guard < 12; guard += 1) {
      const removed = await client.evaluate(`(() => {
        const del = document.querySelector('[data-fitting-delete]')
        if (!del) return false
        del.click()
        return true
      })()`)
      if (!removed) break
      await sleep(250)
    }
    await client.evaluate(`(() => {
      const name = document.querySelector('[data-fitting-name]')
      const kind = document.querySelector('[data-fitting-kind]')
      if (!name || !kind) return false
      const inputSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      const selectSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      selectSetter.call(kind, 'hingePlate')
      kind.dispatchEvent(new Event('change', { bubbles: true }))
      inputSetter.call(name, 'Blum CLIP 173H7100')
      name.dispatchEvent(new Event('input', { bubbles: true }))
      document.querySelector('[data-fitting-save]')?.click()
      return true
    })()`)
    await sleep(700)
    await elementKeyShot(client, language, 'mfg-fittings', '[data-hardware-list]')
    await client.evaluate(`document.querySelector('[data-part-editor]')?.scrollIntoView({ block: 'start' })`)
    await sleep(600)
    await shot(client, language, 'edit')
    // The part editor after adding one shelf: add/remove controls and features.
    await client.evaluate(`document.querySelector('[data-part-add-part]')?.click()`)
    await sleep(800)
    await elementKeyShot(client, language, 'mfg-part-ops', '[data-part-editor]')
    await furnitureShot(client, language, 'furniture3d')
    // Without a CNC the same piece becomes the free cut list and A4 layout.
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-project-output]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'cutService')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(500)
    await click(client, '[data-project-create]')
    await sleep(2600)
    await elementKeyShot(client, language, 'mfg-cutlayout', '[data-cutlayout-preview]')
    await click(client, '[data-project-split]')
    await sleep(5200)
    await scrollPane(client, 0)
    await shot(client, language, 'split')
    await hiddenShot(client, language, 'split3d')
    await openDialogTab(client, 'labels')
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-label-preview] svg').length`)) >= 2, 'label preview', 20000)
    await scrollPane(client, 0)
    await shot(client, language, 'labels')
    await elementShot(client, language, 'qr', '[data-label-preview]')

    // Extended tools are their own dialog on the same Tools ribbon.
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-command="advancedTools"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'advanced dialog', 30000)
    await sleep(1000)
    await shot(client, language, 'extended')

    // One figure per Advanced tools tab, in the reader's language.
    const ADV_TABS = ['exchange', 'drawings', 'kinematics', 'fea', 'standards', 'fits', 'ai', 'config', 'surface', 'script', 'history', 'tnp']
    for (const tab of ADV_TABS) {
      await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="${tab}"]')?.click()`)
      await sleep(750)
      await client.evaluate(`(() => { const pane = document.querySelector('[role="dialog"] [data-adv-pane]'); if (pane) pane.scrollTop = 0 })()`)
      await sleep(250)
      await dialogKeyShot(client, language, `adv-${tab}`)
    }

    // Settings → Updates chapter.
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)
    await sleep(600)
    await client.evaluate(`document.querySelector('.avatar-button')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[data-section]')`), 'settings dialog', 20000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-section="updates"]')?.click()`)
    await sleep(900)
    // Run one real check so the chapter shows the answer instead of the idle
    // panel (and proves that a rate-limited GitHub does not end in 403).
    await client.evaluate(`document.querySelector('[data-update-check]')?.click()`)
    await sleep(2500)
    await dialogKeyShot(client, language, 'settings-updates')

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 8000)
    if (exitCode === 'timeout') killApp(port)
  } catch (error) {
    log('FAIL', language, String(error?.stack || error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 3000)
    killApp(port)
    process.exitCode = 1
  }
}

log('done', SHOTS.length * list.length, 'screenshots')
process.exit(process.exitCode ?? 0)
