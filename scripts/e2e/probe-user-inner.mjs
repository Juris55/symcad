import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The user's exact case: a disc whose outline is filleted with the INNER
 * (groove) side and whose eight holes carry flat counterbores on both faces.
 * The save under test is the torn build-14 file (a boolean fallback left a
 * black wedge); opening it must heal it, and re-applying must be a no-op.
 */
const port = Number(process.argv[2] ?? 9436)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-inner.symcad')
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
const zoom = async (clicks) => {
  for (let index = 0; index < clicks; index += 1) {
    await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
      if (!button) return false
      button.click()
      return true
    })()`)
    await sleep(700)
  }
}

try {
  const one = await launch(port, 'disc-inner')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(7000)
  const opened = await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log('opened', JSON.stringify(opened))
  if (!(opened.edgeDebug || []).includes('rims-only')) throw new Error(`heal did not rebuild the outline directly: ${JSON.stringify(opened.edgeDebug)}`)
  const healed = opened.state?.[0]?.vertices ?? 0
  if (!healed) throw new Error('no mesh after open')

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)

  // Reopen the command: the inner side and both-face counterbores must be
  // restored, then Apply must keep exactly the same part.
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)
  const dialog = await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-hole-rim-card').length,
    off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
    sides: [...document.querySelectorAll('.solid-feature-segment button.on, .solid-hole-rim-choice button.on')].map((b) => b.innerText.trim()),
    radius: document.querySelector('.solid-hole-rim-radius input')?.value ?? null,
    depth: document.querySelector('.solid-hole-rim-depth input')?.value ?? null,
  }))()`)
  log('dialog', JSON.stringify(dialog))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'reapplied', 180000)
  await sleep(3500)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after reapply', JSON.stringify(after))
  if (after.edgeDebug.includes('csg')) throw new Error(`outline fell back to CSG: ${JSON.stringify(after.edgeDebug)}`)
  if ((after.state?.[0]?.vertices ?? 0) !== healed) throw new Error(`re-apply changed the part: ${healed} -> ${after.state?.[0]?.vertices}`)

  await clickCommand('ietilpin|fit')
  await sleep(2600)
  await zoom(2)
  await sleep(900)
  await shot('152-ieksejais-augsa.png')
  await clickCommand('apakš')
  await sleep(2600)
  await zoom(2)
  await sleep(900)
  await shot('153-ieksejais-apaksa.png')
  await clickCommand('izometrija|isometric')
  await sleep(2200)
  await shot('154-ieksejais-izometrija.png')

  log('PASS', `healed and reapplied without a boolean: ${healed} vertices`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
