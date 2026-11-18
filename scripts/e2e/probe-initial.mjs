import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9453)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'initial-probe.symcad')
copyFileSync(source, local)
let client

try {
  const one = await launch(port, 'initial-probe')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(2500)
  log('rows', await client.evaluate("JSON.stringify([...document.querySelectorAll('.tree-mesh-name')].map((e) => e.innerText.trim()))"))
  log('click', await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; const last = rows[rows.length - 1]; last?.click(); return last?.innerText.trim() ?? 'none' })()"))
  await sleep(600)
  log('selected', await client.evaluate("(() => { const t = document.querySelector('.tree-mesh.selected, .tree-mesh-name.selected'); return t ? t.innerText.trim() : 'none' })()"))
  await client.evaluate("(() => { const b = [...document.querySelectorAll('.su-commandbar-button')].find((x) => (x.innerText || '').trim() === 'Noapaļot'); b?.click(); return Boolean(b) })()")
  await sleep(1500)
  log('initial', await client.evaluate('JSON.stringify(window.__solidInitial ?? null)'))
  log('dialog', await client.evaluate(`JSON.stringify({
    seat: (() => { const box = [...document.querySelectorAll('.solid-feature-check')].find((el) => /cauruma malu|hole rim/i.test(el.innerText || '')); return box?.querySelector('input[type=checkbox]')?.checked ?? null })(),
    edges: document.querySelectorAll('.solid-feature-edge').length,
    on: document.querySelectorAll('.solid-feature-edge.on').length,
    rims: document.querySelectorAll('.solid-hole-rim-card').length,
  })`))
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, '149-dialog-initial.png'), Buffer.from(image.data, 'base64'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
