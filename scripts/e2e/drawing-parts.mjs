import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9391)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 260)}`)
}
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 20) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true }
})()`)
const clickViewport = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => re.test(b.getAttribute('title') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, title: hit.getAttribute('title') }
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const verts = async () => {
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(300)
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}
const newDocument = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(700)
}
const openLibrary = async () => {
  const opened = await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library', 12000)
  await sleep(500)
  return opened
}
const insertPreset = (name) => client.evaluate(`(() => {
  const card = [...document.querySelectorAll('.library-preset')].find((el) => (el.innerText || '').toLowerCase().includes(${JSON.stringify(name)}.toLowerCase()))
  if (!card) return { ok: false }
  const button = [...card.querySelectorAll('button')].find((b) => /ievietot|insert/i.test(b.innerText || ''))
  if (!button) return { ok: false }
  button.click()
  return { ok: true }
})()`)

try {
  const one = await launch(port, 'drawing-parts')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  const presets = [
    ['skrējratu korpuss', '31-skrejratu-korpuss.png', 1500],
    ['atbalsta kronšteins', '32-atbalsta-kronsteins.png', 400],
    ['elektronikas kārba', '33-elektronikas-karba.png', 300],
  ]
  for (const [name, file, minVerts] of presets) {
    await openLibrary()
    const before = await meshCount()
    const inserted = await insertPreset(name)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.library-modal')")), 'library closed', 8000).catch(() => null)
    await sleep(1500)
    const after = await meshCount()
    const count = await verts()
    record(`Bibliotēka: ${name}`, inserted.ok && after === before + 1 && count > minVerts, { before, after, verts: count })
    const orbitResult = await clickViewport('orbīt|pagriezt|orbit|rotate')
    await sleep(500)
    const fitResult = await clickViewport('ietilpin|fit')
    log('view buttons', JSON.stringify({ orbitResult, fitResult }))
    await sleep(1500)
    await shot(file)
    // Save the inserted preset as a permanent library item too.
    const saved = await clickText('button', 'pievienot bibliotēkai')
    log('save to library', JSON.stringify(saved))
    await sleep(500)
    await newDocument()
  }

  await openLibrary()
  const libraryState = await client.evaluate(`(() => ({
    presets: [...document.querySelectorAll('.library-preset')].map((e) => (e.innerText || '').split('\\n').filter(Boolean).slice(0, 2).join(' · ')),
    items: [...document.querySelectorAll('.library-card strong')].map((e) => e.innerText.trim()),
  }))()`)
  record('Rasējumu detaļas redzamas bibliotēkā', libraryState.presets.length >= 3, libraryState)
  await shot('34-rasējumu-bibliotēka.png')
  await client.evaluate("(() => { document.querySelector('.modal-backdrop')?.click(); return true })()")

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-drawing-parts-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
