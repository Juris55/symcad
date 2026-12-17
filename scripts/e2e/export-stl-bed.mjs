import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { STLLoader } from 'three-stdlib'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Real-app check of the STL export: build an 80 x 20 x 40 mm box, save it to
 * the parts library (no native dialog) and measure the STL the app wrote.
 * A slicer must see 80 x 40 x 20 mm, Z up, with the lowest point at Z = 0.
 */
const port = Number(process.argv[2] ?? 9501)
const tag = `export-stl-${Date.now()}`
// The app writes real files into this folder instead of opening the Windows
// folder picker, which a headless run cannot answer.
const exportDir = join(root, '.tmp', 'e2e', `exports-${tag}`)
mkdirSync(exportDir, { recursive: true })
process.env.SYMCAD_TEST_EXPORT_DIR = exportDir
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail ?? null).slice(0, 400)}`)
}

let client
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 25) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickExact = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.getAttribute('title')).filter(Boolean).slice(0, 40) }
  if (hit.disabled) return { ok: false, disabled: true }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const createPart = () => client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
const setField = (index, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.part-builder-modal .pb-field input')][${index}]
  if (!input) return { ok: false, count: document.querySelectorAll('.part-builder-modal .pb-field input').length }
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  input.focus()
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  // Enter commits the field the same way a user does; a plain blur only
  // sometimes reached React's handler and left the old depth.
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return { ok: true, label: input.closest('.pb-field')?.innerText?.split('\\n')[0] ?? '', value: input.value }
})()`)

/** Print coordinates of the STL the app wrote: X/Y are the plate, Z is height. */
function measure(bytes) {
  const geometry = new STLLoader().parse(bytes.slice().buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  return {
    x: +(box.max.x - box.min.x).toFixed(2),
    y: +(box.max.y - box.min.y).toFixed(2),
    z: +(box.max.z - box.min.z).toFixed(2),
    minZ: +box.min.z.toFixed(2),
  }
}

try {
  const app = await launch(port, tag)
  client = app.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  const opened = await clickExact('^(Kaste|Box)$')
  record('Kastes veidotājs atveras', opened.ok, opened)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(300)

  const fields = []
  const labels = await client.evaluate("(() => [...document.querySelectorAll('.part-builder-modal .pb-field')].map((f) => (f.innerText || '').trim().split('\\n')[0]))()")
  log('fields', JSON.stringify(labels))
  for (const [index, value] of [[1, 80], [2, 20], [3, 40]]) fields.push(await setField(index, value))
  log('set', JSON.stringify(fields))
  await sleep(300)
  log('values', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.part-builder-modal .pb-field')].map((f) => (f.innerText || '').replace(/\\n/g, '=')).slice(0, 6))()")))
  await createPart()
  await waitFor(async () => (await meshCount()) >= 1, 'box mesh')

  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  await clickExact('^(Ietilpināt|Fit view)$')
  await sleep(900)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/export-stl-bed.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/export-stl-bed.png')

  const saved = await clickText('button', 'Pievienot bibliotēkai')
  record('Poga "Pievienot bibliotēkai" atrasta', saved.ok, saved)
  const libraryFile = join(root, '.tmp', 'e2e', `data-${tag}`, 'library.json')
  await waitFor(() => existsSync(libraryFile), 'library.json', 15000)
  await sleep(800)
  const data = JSON.parse(readFileSync(libraryFile, 'utf8'))
  const item = data.items?.[0]
  log('library item', JSON.stringify({ name: item?.name, bytes: item?.dataBase64?.length ?? 0 }))
  const bytes = Buffer.from(item?.dataBase64 ?? '', 'base64')
  const size = measure(bytes)
  record('STL ir milimetros (X = 80)', Math.abs(size.x - 80) < 0.05, size)
  record('STL guļ uz galda ar platumu 40 (printera Y)', Math.abs(size.y - 40) < 0.05, size)
  record('STL augstums ir 20 (printera Z)', Math.abs(size.z - 20) < 0.05, size)
  record('STL apakša ir uz galda (min Z = 0)', Math.abs(size.minZ) < 0.05, size)

  // The mesh tab must offer every format, not only STL.
  await clickText('.workspace-tab', 'Tīkls')
  await sleep(400)
  const meshButtons = await client.evaluate("(() => [...document.querySelectorAll('button')].map((b) => (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()).filter((l) => /^Eksportēt (STL|OBJ|PLY|GLB)$/.test(l)))()")
  record('Tīkls rāda 4 eksporta pogas', meshButtons.length === 4, meshButtons)
  const stlButton = await clickExact('^Eksportēt STL$')
  record('Poga "Eksportēt STL" ir', stlButton.ok, stlButton)
  const dialogShown = await waitFor(async () => await client.evaluate("!!document.querySelector('.export-plane-modal')"), 'export plane dialog', 6000).catch(() => false)
  const planes = await client.evaluate("(() => [...document.querySelectorAll('[data-export-plane]')].map((b) => (b.innerText || '').trim().split('\\n')[0]))()")
  record('Plaknes dialogs rāda 3 plaknes', Boolean(dialogShown) && planes.length === 3, planes)
  record('Plaknes ir latviski', planes.join(' ').includes('Pamatne XZ') && planes.join(' ').includes('Priekša XY') && planes.join(' ').includes('Sāns YZ'), planes)
  const shotDialog = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/export-plane-dialog.png', Buffer.from(shotDialog.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/export-plane-dialog.png')
  const closed = await client.evaluate("(() => { const b=[...document.querySelectorAll('.export-plane-modal footer button')].find((x)=>x.dataset.exportPlaneGo===undefined); b?.click(); return Boolean(b) })()")
  record('Dialogs aizveras ar Atcelt', closed && !(await client.evaluate("!!document.querySelector('.export-plane-modal')")), { closed })

  // Every plane must write a real file with the right print size.
  const listExports = (extension) => readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith(extension))
  const newestFile = async (extension, before, label) => {
    await waitFor(() => listExports(extension).length > before, label, 20000)
    const files = listExports(extension)
      .map((name) => ({ name, time: statSync(join(exportDir, name)).mtimeMs }))
      .sort((a, b) => b.time - a.time)
    return join(exportDir, files[0].name)
  }
  const expectPlane = {
    xz: { x: 80, y: 40, z: 20 },
    xy: { x: 80, y: 20, z: 40 },
    yz: { x: 40, y: 20, z: 80 },
  }
  for (const plane of ['xz', 'xy', 'yz']) {
    const before = listExports('.stl').length
    const opened = await clickExact('^Eksportēt STL$')
    if (!opened.ok) {
      record(`Plakne ${plane}: dialogs atveras`, false, opened)
      continue
    }
    await waitFor(async () => await client.evaluate("!!document.querySelector('.export-plane-modal')"), `plane dialog ${plane}`, 6000)
    await client.evaluate(`(() => { document.querySelector('[data-export-plane="${plane}"]')?.click(); return true })()`)
    const pressed = await client.evaluate(`(() => document.querySelector('[data-export-plane="${plane}"]')?.getAttribute('aria-pressed') === 'true')()`)
    record(`Plakne ${plane}: kartīte atlasās`, Boolean(pressed), { pressed })
    await client.evaluate("(() => { document.querySelector('[data-export-plane-go]')?.click(); return true })()")
    const file = await newestFile('.stl', before, `STL fails plaknei ${plane}`).catch(() => null)
    if (!file) {
      record(`Plakne ${plane}: fails ierakstīts`, false, { exportDir })
      continue
    }
    const size = measure(readFileSync(file))
    const want = expectPlane[plane]
    const ok = Math.abs(size.x - want.x) < 0.05 && Math.abs(size.y - want.y) < 0.05 && Math.abs(size.z - want.z) < 0.05 && Math.abs(size.minZ) < 0.05
    record(`Plakne ${plane}: fails ${file.split(/[\\/]/).pop()} ir ${want.x}×${want.y}×${want.z}`, ok, size)
    log(`plane ${plane} file`, JSON.stringify({ file, size }))
  }

  // The other three formats must write a real file from the same tab.
  for (const [label, extension, minimum] of [['Eksportēt OBJ', '.obj', 100], ['Eksportēt PLY', '.ply', 100], ['Eksportēt GLB', '.glb', 1000]]) {
    const before = listExports(extension).length
    const clicked = await clickExact(`^${label}$`)
    const file = clicked.ok ? await newestFile(extension, before, `${extension} fails`).catch(() => null) : null
    const bytes = file ? statSync(file).size : 0
    record(`Tīkls eksportē ${extension} (${label})`, Boolean(file) && bytes >= minimum, { clicked, file, bytes })
  }

} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
