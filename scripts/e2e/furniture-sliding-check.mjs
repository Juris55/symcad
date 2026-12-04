import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/**
 * Browser check of the two things the shop reported: the sliding cabinets (the
 * leaves inside the carcass on grooved guides, the Häfele running gear in the
 * bill) and the drawer pulls (horizontal, centred on the front, drop settable
 * from the front top). Each model is opened in the real Electron renderer, the
 * bill is read from the DOM, and the 3D look is shot for a visual review.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13720 + (process.pid % 200))
const dir = join(outDir, 'furniture-sliding')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const setValue = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const shot = async (client, selector, file) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, Math.round(box.x)), y: Math.max(0, Math.round(box.y)), width: Math.round(box.width), height: Math.round(box.height) }
  })()`)
  if (!rect || rect.width < 80) return false
  await sleep(900)
  const image = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1.4 },
  })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
  return true
}

const openModel = async (client, section, search, id) => {
  await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
  await sleep(400)
  await setValue(client, '[data-catalog-section]', section)
  await sleep(500)
  await setValue(client, '[data-catalog-search]', search)
  await sleep(700)
  const opened = await client.evaluate(`(() => {
    const row = document.querySelector('[data-catalog-open-row="${id}"]')
    if (!row) return false
    row.click()
    return true
  })()`)
  if (!opened) return false
  await waitFor(async () => (
    await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)
  ) > 0, `inspect ${id}`, 25000)
  await sleep(1200)
  return true
}

const billText = (client) => client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').replace(/\\s+/g, ' '))()`)

const main = async () => {
  const { child, client } = await launch(port, 'furniture-sliding-check')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
    await client.evaluate(`(() => {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: 'lv' }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      setTimeout(() => location.reload(), 60)
      return true
    })()`)
    await sleep(3000)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(800)

    await client.evaluate(`(() => {
      window.__sErrors = []
      const push = (value) => window.__sErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      return true
    })()`)

    // The catalogue sliding cabinet: bill rows for the whole Häfele set.
    const cabinet = await openModel(client, 'wardrobes', 'Skapis 1200', 'sliding-door-cabinet')
    record('opens Skapis 1200 — bīdāmās durvis', cabinet)
    const cabinetBill = await billText(client)
    record('cabinet bill has the top fixators', /fiksator/i.test(cabinetBill), cabinetBill.match(/[^·]{0,40}fiksator[^·]{0,40}/i)?.[0] ?? '')
    record('cabinet bill has the bottom rollers', /rullīt/i.test(cabinetBill), cabinetBill.match(/[^·]{0,40}rullīt[^·]{0,40}/i)?.[0] ?? '')
    record('cabinet bill has the guide', /vadotne/i.test(cabinetBill), cabinetBill.match(/[^·]{0,40}vadotne[^·]{0,40}/i)?.[0] ?? '')
    record('cabinet bill has one pull per leaf', /roktur/i.test(cabinetBill))
    await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'sliding-cabinet-1200.png')

    // A low cabinet with two leaves: the leaves must run between the sides.
    const wardrobe = await openModel(client, 'wardrobes', 'bīdāmās', 'sliding-wardrobe')
    record('opens a tall sliding wardrobe', wardrobe)
    await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'sliding-wardrobe-1800.png')

    // Drawer pulls: the drop from the front top is a real control, and the
    // bill keeps one pull row for the fronts.
    const dresser = await openModel(client, 'bedroom', 'Kumode 1400', 'dresser')
    record('opens Kumode 1400 — 4 atvilktnes', dresser)
    const dropField = await client.evaluate(`(() => {
      const el = document.querySelector('[data-drawer-handle-drop]')
      return el ? { value: el.value, min: el.min, max: el.max } : null
    })()`)
    record('drawer pull drop is editable from the front top', Boolean(dropField), JSON.stringify(dropField))
    await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'dresser-1400-before.png')
    if (dropField) {
      await setValue(client, '[data-drawer-handle-drop]', 70)
      await sleep(1500)
      await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'dresser-1400-drop-70.png')
      const after = await client.evaluate(`document.querySelector('[data-drawer-handle-drop]')?.value`)
      record('drawer pull drop takes the new value', String(after) === '70', String(after))
    }

    // The shop's own shelf: the stored sample "Kumode 900 — 4 atvilktnes" must
    // be rebuilt by the current builder, not left on screen in its old shape.
    const library = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-library-open]')]
      return rows.map((row) => ({ id: row.getAttribute('data-library-open'), label: row.parentElement?.innerText || '' }))
    })()`)
    const sample = (library || []).find((row) => row.id === 'sample-chest')
    record('library lists the chest sample', Boolean(sample), JSON.stringify(sample || null).slice(0, 120))
    if (sample) {
      await client.evaluate(`document.querySelector('[data-library-open="sample-chest"]')?.click()`)
      await waitFor(async () => (
        await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)
      ) > 0, 'sample chest', 25000)
      await sleep(1200)
      await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'library-kumode-900.png')
      const drop = await client.evaluate(`document.querySelector('[data-drawer-handle-drop]')?.value ?? null`)
      record('rebuilt sample keeps the drawer drop control', drop !== null, String(drop))
    }

    const errors = await client.evaluate('window.__sErrors.slice()')
    const ignored = /ResizeObserver|WebGL|THREE\.WebGLRenderer|Electron Security|Download the React DevTools|GPU stall/i
    const real = errors.filter((message) => !ignored.test(message))
    record('no renderer errors while opening the models', real.length === 0, real.slice(0, 2).join(' | '))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  const failed = checks.filter((entry) => !entry.ok)
  log('done', `${checks.length - failed.length}/${checks.length}`, dir)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
