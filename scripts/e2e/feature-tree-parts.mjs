import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9403)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => { results.push({ name, ok, note }); log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 200)}`) }
const shot = async (file) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const rows = () => client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map((e) => e.innerText.trim()))()")
const verts = async () => {
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}
const insert = async (pattern) => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library')
  await sleep(400)
  const ok = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-preset')].find((el) => new RegExp(${JSON.stringify(pattern)}, 'i').test(el.innerText || ''))
    const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
    button?.click()
    return !!button
  })()`)
  await sleep(3200)
  return ok
}
const fit = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1400)
}

try {
  const one = await launch(port, 'feature-tree-parts')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  for (const [pattern, file, minRows] of [
    ['skr.jratu korpuss', '55-feature-tree-korpuss.png', 7],
    ['atbalsta kron.teins', '56-feature-tree-kronsteins.png', 10],
  ]) {
    const inserted = await insert(pattern)
    const steps = await rows()
    record(`Koks: ${pattern}`, inserted && steps.length >= minRows, { inserted, steps: steps.length })
    await fit()
    await client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")
    await sleep(400)
    await shot(file)
    await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
    await sleep(800)
  }

  // Deleting the rib pattern must remove the ribs from the housing.
  await insert('skr.jratu korpuss')
  const before = await verts()
  const ribs = await client.evaluate("(() => [...document.querySelectorAll('.ft-row')].findIndex((row) => /Ribu raksts/i.test(row.innerText || '')))()")
  const removed = await client.evaluate(`(() => {
    const row = [...document.querySelectorAll('.ft-row')][${ribs}]
    if (!row) return false
    const buttons = [...row.querySelectorAll('button')]
    buttons[buttons.length - 1]?.click()
    return true
  })()`)
  await sleep(3000)
  const after = await verts()
  const steps = await rows()
  record('Korpusa ribas var izdzēst', removed && !steps.some((s) => /Ribu/i.test(s)) && after !== before, { before, after, steps: steps.length })
  await fit()
  await client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")
  await sleep(400)
  await shot('57-feature-tree-korpuss-bez-ribam.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-feature-tree-parts-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
