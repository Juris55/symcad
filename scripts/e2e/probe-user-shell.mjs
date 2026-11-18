import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The user's exact case: a part-builder box made hollow with Dobot (shell,
 * open top), then Noapaļot vai Šķautņot. Dump the edge rows, mark one edge,
 * check the yellow selection, and apply. Screenshots 173-176.
 */
const port = Number(process.argv[2] ?? 9483)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'user-shell.symcad')
mkdirSync(join(root, '.tmp', 'e2e'), { recursive: true })
copyFileSync(source, local)
let client

const shot = async (name) => {
  await sleep(500)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'user-shell')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)
  const opened = await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('opened', JSON.stringify(opened))

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  log('fillet', await clickCommand('^Noapaļot$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)

  const dialog = await client.evaluate(`(() => ({
    rows: [...document.querySelectorAll('.solid-feature-edge')].map((row) => (row.innerText || '').replace(/\\s+/g, ' ')),
    groups: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')),
    empty: document.querySelector('.solid-feature-edge-empty')?.innerText ?? null,
  }))()`)
  log('dialog', JSON.stringify(dialog))
  await shot('173-kaste-doba-malas.png')

  // Mark a single vertical (corner) row: the four verticals are the short ones.
  const picked = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-feature-edge')]
    const info = rows.map((row) => (row.innerText || '').replace(/\\s+/g, ' '))
    const vertical = rows.find((row) => /20\\.0 mm/.test(row.innerText || ''))
    const target = vertical ?? rows[0]
    target?.click()
    return { count: rows.length, clicked: (target?.innerText || '').replace(/\\s+/g, ' '), info }
  })()`)
  log('picked', JSON.stringify(picked))
  await sleep(900)
  const marked = await client.evaluate(`(() => ({
    on: [...document.querySelectorAll('.solid-feature-edge.on')].map((row) => (row.innerText || '').replace(/\\s+/g, ' ')),
    sizes: [...document.querySelectorAll('.solid-feature-edge-row')].map((row) => (row.innerText || '').replace(/\\s+/g, ' ')),
    sides: [...document.querySelectorAll('.solid-feature-edge-row .solid-side-toggle')].map((b) => b.innerText.trim() + ':' + b.className),
  }))()`)
  log('marked', JSON.stringify(marked))
  log('inner', await clickCommand('ietilpin|fit'))
  await client.evaluate("(() => { const b = [...document.querySelectorAll('.solid-feature-segment button, .solid-feature-edge-picks button')].find((x) => /Iekšējā/i.test(x.innerText || '')); b?.click(); return Boolean(b) })()")
  await sleep(1200)
  await shot('174-kaste-doba-viena-mala-iekseja.png')

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('after apply', JSON.stringify(after))
  await shot('175-kaste-doba-viena-mala-piemerota.png')
  log('PASS', 'dumped shell dialog and applied one edge')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
