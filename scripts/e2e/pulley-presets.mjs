import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9399)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => { results.push({ name, ok, note }); log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 220)}`) }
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
  const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
  button?.click()
  return !!button
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const labels = () => client.evaluate("(() => [...document.querySelectorAll('input[aria-label]')].map((e) => e.getAttribute('aria-label')))()")
const setNumber = (pattern, value) => client.evaluate(`(async () => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const input = [...document.querySelectorAll('input[aria-label]')].find((el) => re.test(el.getAttribute('aria-label') || ''))
  if (!input) return { ok: false }
  input.focus()
  await new Promise((r) => setTimeout(r, 60))
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, String(${JSON.stringify(value)}))
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 80))
  input.blur()
  return { ok: true }
})()`)
const fit = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1300)
}

try {
  const one = await launch(port, 'pulley-presets')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  const pulleys = [
    ['zobu skriemelis', '47-skriemelis-zobu.png', /zobu skaits|teeth/i],
    ['3 rievu', '48-skriemelis-3-rievu.png', /riev|groove/i],
    ['5 rievu', '49-skriemelis-5-rievu.png', /riev|groove/i],
  ]
  for (const [name, file, paramPattern] of pulleys) {
    await openLibrary()
    const before = await meshCount()
    const ok = await insert(name)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.library-modal')")), 'closed', 8000).catch(() => null)
    await sleep(1500)
    const after = await meshCount()
    const names = await labels()
    record(`Skriemelis: ${name}`, ok && after === before + 1 && names.some((l) => paramPattern.test(l)), { before, after, labels: names.slice(0, 10) })
    await fit()
    await shot(file)
    await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
    await sleep(700)
  }

  // The timing pulley's belt width stays parametric.
  await openLibrary()
  await insert('zobu skriemelis')
  await sleep(1500)
  const changed = await setNumber('^Platums$|^Width$', 10)
  await sleep(1200)
  record('Skriemeļa platums ir rediģējams', changed.ok, changed)
  await openLibrary()
  const cards = await client.evaluate("(() => [...document.querySelectorAll('.library-preset')].filter((el) => /skriemel/i.test(el.innerText || '')).length)()")
  record('Bibliotēkā redzami 3 skriemeļi', cards >= 3, { cards })
  await shot('50-skriemelu-biblioteka.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-pulley-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
