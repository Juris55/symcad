import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { killApp, launch, log, outDir, waitFor } from './lib.mjs'

/**
 * Visual check of the two catalogue models the shop keeps reporting: a chest of
 * drawers (every front must carry a horizontal pull in its middle, at a
 * changeable drop from the top edge) and a sliding-door cabinet (the leaves run
 * inside the carcass in grooved guides, with vertical recessed pulls).
 *
 * It drives the dev build (out/) that SymCad.bat starts, orbits the 3D look and
 * writes the shots to .tmp/e2e/furniture-visual.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13560 + (process.pid % 200))
const tag = 'furniture-visual'
const dir = join(outDir, tag)
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const setValue = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const rectOf = (client, selector) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  el.scrollIntoView({ block: 'center' })
  const box = el.getBoundingClientRect()
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
})()`)

const shot = async (client, selector, file, scale = 1.4) => {
  // A rebuilt piece re-renders the panel; wait for the canvas to be measurable
  // again instead of silently skipping the picture.
  let rect = await rectOf(client, selector)
  for (let attempt = 0; attempt < 20 && (!rect || rect.width < 80); attempt += 1) {
    await sleep(400)
    rect = await rectOf(client, selector)
  }
  if (!rect || rect.width < 80) return false
  if (!rect || rect.width < 80) {
    log('shot skipped', file, JSON.stringify(rect))
    return false
  }
  await sleep(1200)
  const image = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale },
  })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
  return true
}

/** Orbit the 3D look with a real drag so the shop sees the piece in space. */
const orbit = async (client, selector, dx, dy) => {
  const rect = await rectOf(client, selector)
  if (!rect) return false
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 })
  const steps = 12
  for (let index = 1; index <= steps; index += 1) {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: cx + (dx * index) / steps, y: cy + (dy * index) / steps, button: 'left', buttons: 1,
    })
    await sleep(16)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + dx, y: cy + dy, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(900)
  return true
}

const openModel = async (client, section, search, rowId) => {
  await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
  await setValue(client, '[data-catalog-section]', section)
  await sleep(500)
  await setValue(client, '[data-catalog-search]', search)
  await sleep(700)
  const opened = await client.evaluate(`(() => {
    const row = document.querySelector('[data-catalog-open-row="' + ${JSON.stringify(rowId)} + '"]')
    if (!row) return false
    row.click()
    return true
  })()`)
  log('open', rowId, opened)
  await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, `inspect ${rowId}`, 30000)
  await sleep(1600)
  return opened
}

const main = async () => {
  const { child, client } = await launch(port, tag)
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(800)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(800)

    // Chest of drawers: the fronts must show a centred horizontal pull.
    await openModel(client, 'bedroom', 'Kumode 900', 'chest-classic')
    const canvas = '[data-furniture-inspect] [data-preview-canvas]'
    await shot(client, canvas, 'chest-900-front.png')
    await orbit(client, canvas, -150, 40)
    await shot(client, canvas, 'chest-900-orbit.png')
    const drop = await client.evaluate(`(() => { const el = document.querySelector('[data-drawer-handle-drop]'); return el ? el.value : null })()`)
    log('drawer handle drop', JSON.stringify(drop))

    // The library sample the shop names in every report: 4 drawers of one
    // width, each with its centred horizontal pull.
    await client.evaluate(`document.querySelector('[data-library-samples]')?.click()`)
    await sleep(900)
    const sampleOpened = await client.evaluate(`(() => {
      const open = document.querySelector('[data-library-open="sample-chest"]')
      if (!open) return false
      open.click()
      return true
    })()`)
    log('open sample-chest', sampleOpened)
    await sleep(2200)
    await shot(client, canvas, 'sample-chest-front.png')
    await orbit(client, canvas, -120, 30)
    await shot(client, canvas, 'sample-chest-orbit.png')
    log('sample drop', JSON.stringify(await client.evaluate(`document.querySelector('[data-drawer-handle-drop]')?.value ?? null`)))

    // Under-bed drawers: the pull must sit on the front face, not inside the bed.
    // A hinged cabinet: the new side distance moves the pull across the front.
    const cabinetOpened = await client.evaluate(`(() => {
      const open = document.querySelector('[data-library-open="sample-cabinet"]')
      if (!open) return false
      open.click()
      return true
    })()`)
    log('open sample-cabinet', cabinetOpened)
    await sleep(2200)
    await shot(client, canvas, 'cabinet-default.png')
    const sideFields = await client.evaluate(`(() => {
      const side = document.querySelector('[data-handle-side]')
      const offset = document.querySelector('[data-handle-side-offset]')
      return side && offset ? { side: side.value, offset: offset.value } : null
    })()`)
    log('side fields', JSON.stringify(sideFields))
    await setValue(client, '[data-handle-side]', 'right')
    await setValue(client, '[data-handle-side-offset]', 120)
    // Any option change drops the built piece: the 3D look only comes back
    // through "Izveidot mēbeli 3D".
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'rebuild right 120', 30000)
    await sleep(1600)
    await shot(client, canvas, 'cabinet-side-right-120.png')
    await setValue(client, '[data-handle-side-offset]', 40)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'rebuild right 40', 30000)
    await sleep(1600)
    await shot(client, canvas, 'cabinet-side-right-40.png')
    log('side after', JSON.stringify(await client.evaluate(`(() => ({
      side: document.querySelector('[data-handle-side]')?.value,
      offset: document.querySelector('[data-handle-side-offset]')?.value,
    }))()`)))

    await client.evaluate(`document.querySelector('[data-library-samples]')?.scrollIntoView({ block: 'start' })`)
    const bedOpened = await client.evaluate(`(() => {
      const open = document.querySelector('[data-library-open="sample-bed"]')
      if (!open) return false
      open.click()
      return true
    })()`)
    log('open sample-bed', bedOpened)
    await sleep(2400)
    await shot(client, canvas, 'sample-bed-front.png')
    await orbit(client, canvas, -140, 0)
    await shot(client, canvas, 'sample-bed-orbit.png')

    // Sliding cabinet: leaves inside the carcass, vertical pulls.
    // A kitchen run with sliding fronts in both rows: the wall cupboards must
    // carry the same leaves and tracks as the base units.
    const kitchenOpened = await client.evaluate(`(() => {
      const open = document.querySelector('[data-library-open="sample-kitchen-handles"]')
      if (!open) return false
      open.click()
      return true
    })()`)
    log('open sample-kitchen-handles', kitchenOpened)
    await sleep(2400)
    await setValue(client, '[data-project-door-style]', 'sliding')
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'rebuild kitchen sliding', 30000)
    await sleep(2000)
    await shot(client, canvas, 'kitchen-sliding-front.png')
    await orbit(client, canvas, -150, -20)
    await shot(client, canvas, 'kitchen-sliding-orbit.png')
    const kitchenHardware = await client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').split('\\n').filter((line) => /fiksator|rull|vadotn|roktur/i.test(line)))()`)
    log('kitchen hardware', JSON.stringify(kitchenHardware))

    // Sliding cabinet: leaves inside the carcass, vertical pulls.
    await openModel(client, 'wardrobes', 'Skapis 1200', 'sliding-door-cabinet')
    await shot(client, canvas, 'sliding-1200-front.png')
    await orbit(client, canvas, -170, -30)
    await shot(client, canvas, 'sliding-1200-orbit-left.png')
    await orbit(client, canvas, 170, 30)
    await orbit(client, canvas, 60, 90)
    await shot(client, canvas, 'sliding-1200-orbit-above.png')
    const hardware = await client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').split('\\n').filter((line) => /fiksator|rull|vadotn|roktur/i.test(line)))()`)
    log('hardware', JSON.stringify(hardware))
    log('done, shots in', dir)
  } finally {
    client.close()
    killApp(port)
    child.removeAllListeners()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error(error)
  killApp(port)
  process.exit(1)
})
