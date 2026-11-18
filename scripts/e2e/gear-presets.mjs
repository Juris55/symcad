import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9393)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 240)}`)
}
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const clickViewport = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => re.test(b.getAttribute('title') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true }
})()`)
const openLibrary = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library', 12000)
  await sleep(500)
}
const insertGear = (name) => client.evaluate(`(() => {
  const card = [...document.querySelectorAll('.library-preset')].find((el) => (el.innerText || '').toLowerCase().includes(${JSON.stringify(name)}.toLowerCase()))
  if (!card) return { ok: false }
  const button = [...card.querySelectorAll('button')].find((b) => /ievietot|insert/i.test(b.innerText || ''))
  if (!button) return { ok: false }
  button.click()
  return { ok: true }
})()`)
const newDocument = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(700)
}
const frameView = async () => {
  await clickViewport('orbīt|orbit')
  await sleep(400)
  await clickViewport('ietilpin|fit')
  await sleep(1500)
}

try {
  const one = await launch(port, 'gear-presets')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  const gears = [
    ['cilindriskais zobrats', '35-zobrats-cilindriskais.png'],
    ['slīpzobrats', '36-zobrats-slipais.png'],
    ['iekšējais zobrats', '37-zobrats-ieksējais.png'],
    ['konusveida zobrats', '38-zobrats-konusveida.png'],
    ['tārpu zobrats', '39-zobrats-tarps.png'],
    ['planētu zobrats', '40-zobrats-planetu.png'],
    ['zobstienis', '41-zobrats-zobstienis.png'],
    ['hipoidālais zobrats', '42-zobrats-hipoidais.png'],
  ]

  for (const [name, file] of gears) {
    await openLibrary()
    const before = await meshCount()
    const inserted = await insertGear(name)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.library-modal')")), 'library closed', 8000).catch(() => null)
    await sleep(1200)
    const after = await meshCount()
    record(`Zobrats: ${name}`, inserted.ok && after === before + 1, { before, after })
    await frameView()
    await shot(file)
    await newDocument()
  }

  await openLibrary()
  const state = await client.evaluate(`(() => ({
    gears: [...document.querySelectorAll('.library-preset')].filter((el) => /zobr|tārpu|planētu|zobstienis|hipoid/i.test(el.innerText || '')).length,
    titles: [...document.querySelectorAll('.library-presets-title')].map((e) => e.innerText.trim()),
  }))()`)
  record('Visi 8 zobrati redzami bibliotēkā', state.gears >= 8, state)
  await shot('43-zobratu-biblioteka.png')
  await client.evaluate("(() => { document.querySelector('.modal-backdrop')?.click(); return true })()")

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-gear-presets-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
