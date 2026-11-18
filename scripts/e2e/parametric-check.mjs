import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9397)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 260)}`)
}
const shot = async (file) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const openLibrary = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library', 12000)
  await sleep(400)
}
const insert = (name) => client.evaluate(`(() => {
  const card = [...document.querySelectorAll('.library-preset')].find((el) => (el.innerText || '').toLowerCase().includes(${JSON.stringify(name)}.toLowerCase()))
  const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot|insert/i.test(b.innerText || ''))
  button?.click()
  return !!button
})()`)
const verts = async () => {
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}
const setNumber = (labelPattern, value) => client.evaluate(`(async () => {
  const re = new RegExp(${JSON.stringify(labelPattern)}, 'i')
  const input = [...document.querySelectorAll('.properties-panel input')].find((el) => re.test(el.getAttribute('aria-label') || ''))
    ?? [...document.querySelectorAll('input')].find((el) => re.test(el.getAttribute('aria-label') || ''))
  if (!input) return { ok: false }
  input.focus()
  await new Promise((resolve) => setTimeout(resolve, 60))
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, String(${JSON.stringify(value)}))
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 80))
  input.blur()
  await new Promise((resolve) => setTimeout(resolve, 40))
  return { ok: true, value: input.value, label: input.getAttribute('aria-label') }
})()`)

try {
  const one = await launch(port, 'parametric-check')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // 1. Enclosure inserted with a live generator.
  await openLibrary()
  record('Ievietota elektronikas kārba', await insert('elektronikas kārba'), null)
  await sleep(2200)
  const labels = await client.evaluate("(() => [...document.querySelectorAll('input[aria-label]')].map((e) => e.getAttribute('aria-label')))()")
  record('Parametru panelī redzami izmēri', labels.some((l) => /garums|length/i.test(l)) && labels.some((l) => /sienas|wall/i.test(l)), labels.slice(0, 20))
  const before = await verts()
  const changed = await setNumber('^Garums$|^Length$', 200)
  await sleep(2600)
  const after = await verts()
  record('Garuma maiņa pārbūvē detaļu', changed.ok && after !== before && after > 5000, { before, after, changed })
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1400)
  await shot('44-parametru-redigjosana.png')

  // 2. Part builder contains the drawing family and its three kinds.
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('button')].find((b) => /detaļu veidotājs|part builder/i.test(b.innerText || '')); hit?.click(); return !!hit })()")
  await sleep(500)
  const builder = await client.evaluate(`(() => ({
    open: !!document.querySelector('.part-builder-modal'),
    families: [...document.querySelectorAll('.pb-nav-title')].map((e) => e.innerText.trim()),
    kinds: [...document.querySelectorAll('.pb-nav-item')].map((e) => e.innerText.trim()),
  }))()`)
  record('Detaļu veidotājā ir rasējumu saime', builder.open && builder.kinds.some((k) => /skrējratu|flywheel/i.test(k)), builder)
  await shot('45-detalju-veidotajs.png')
  await client.evaluate("(() => { document.querySelector('.part-builder-modal header button')?.click(); return true })()")
  await sleep(400)

  // 3. A gear inserted from the library is parametric too (teeth editable).
  await openLibrary()
  await insert('cilindriskais zobrats')
  await sleep(1800)
  const gearLabels = await client.evaluate("(() => [...document.querySelectorAll('input[aria-label]')].map((e) => e.getAttribute('aria-label')))()")
  record('Zobratam redzami parametri', gearLabels.some((l) => /zobu skaits|teeth/i.test(l)) && gearLabels.some((l) => /modulis|module/i.test(l)), gearLabels.slice(0, 16))
  const gearBefore = await verts()
  const teeth = await setNumber('^Zobu skaits$|^Teeth$', 30)
  await sleep(1800)
  const gearAfter = await verts()
  record('Zobu skaita maiņa pārbūvē zobratu', teeth.ok && gearAfter !== gearBefore, { gearBefore, gearAfter, teeth })
  await shot('46-zobrata-parametri.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-parametric-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
