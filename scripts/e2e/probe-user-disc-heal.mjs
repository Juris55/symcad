import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9421)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// The user's unmodified save (edgeFeature build 13, 18 'inner' sides, 182k
// vertices). It is opened as-is and NOTHING is applied afterwards: the healed
// geometry must already be on screen, because the heal runs inside adoptDocument.
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-part-heal.symcad')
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
  const one = await launch(port, 'disc-heal')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  const opened = await client.evaluate(`(() => { if (typeof window.symcadDebugOpen !== 'function') return 'no hook'; window.symcadDebugOpen(${JSON.stringify(local)}); return 'called' })()`)
  log('open', opened)
  await sleep(4000)
  // The debug hook loads the document but the start screen is dismissed by the
  // UI wrapper, not by it; Escape closes it.
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  // The heal rebuilds the saved edge feature inside adoptDocument; give the
  // rebuild and the first render their time, then read the state WITHOUT
  // pressing Apply anywhere.
  await sleep(9000)
  const state = await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    title: document.querySelector('.document-title-input')?.value ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    rows: [...document.querySelectorAll('.tree-mesh-name')].map((e) => e.innerText.trim()),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
    edgeDebug: window.__edgeDebugLog ?? null,
  }))()`)
  log('state', JSON.stringify(state))
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('ietilpin|fit')
  await sleep(1400)
  await shot('147-atverts-tira-dala.png')

  // Assertions: the on-screen part must be the healed rebuild, not the stale
  // 182k-vertex save, and the direct circular-rim path must have run.
  const verts = Number((state.verts || '').replace(/[^\d]/g, ''))
  if (!verts) throw new Error('no vertex count found in the workspace')
  if (verts > 40000) throw new Error(`stale geometry still shown: ${verts} vertices`)
  const paths = (state.edgeDebug || []).map((entry) => entry?.path)
  if (!paths.includes('rims-only')) throw new Error(`edge feature was not rebuilt on open: ${JSON.stringify(paths)}`)
  const planned = (state.edgeDebug || []).filter((entry) => entry?.path === 'rims-only').map((entry) => entry.planned)
  log('PASS', `healed on open: ${verts} vertices, version ${state.version}, rims-only planned ${planned.join(',')}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
