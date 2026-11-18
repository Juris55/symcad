import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Per-hole seat circle must toggle both ways: off (plain hole) and back on
 * (counterbore), including right after a 3D click marked the same hole.
 */
const port = Number(process.argv[2] ?? 9447)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-toggle.symcad')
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
const seats = () => client.evaluate(`(() => ({
  off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
  on: document.querySelectorAll('.solid-hole-rim-card[data-seat=on]').length,
  builds: window.__symcadBuilds ?? 0,
  offHoles: [...document.querySelectorAll('.solid-hole-rim-card[data-seat=off]')].map((c) => c.dataset.hole),
}))()`)
const toggleRow = (index, side = 'top') => client.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.solid-hole-rim-card')].filter((c) => new RegExp(${JSON.stringify(side)} + '$').test(c.dataset.hole || ''))
  const card = cards[${index}]
  if (!card) return null
  card.querySelector('.solid-hole-rim-toggle')?.click()
  return card.dataset.hole
})()`)

try {
  const one = await launch(port, 'disc-toggle')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(6000)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)

  log('initial', JSON.stringify(await seats()))
  log('toggle 1 off', await toggleRow(0))
  await sleep(1600)
  const firstOff = await seats()
  log('after first off', JSON.stringify(firstOff))
  log('toggle 1 on', await toggleRow(0))
  await sleep(1600)
  log('after first on', JSON.stringify(await seats()))
  const afterOn = await seats()
  if (afterOn.off !== 0) throw new Error(`seat circle did not switch back on: ${JSON.stringify(afterOn)}`)
  if (afterOn.builds <= firstOff.builds) throw new Error('switching the seat on did not refresh the preview')
  await shot('161-ligzdu-parselegs.png')

  // Same session, no radius edit: Apply must cut the seat again (the relief
  // cache key must include the per-hole switches, not only the radii).
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3500)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  const stored = after.state?.[0]?.edgeFeature
  if (!stored) throw new Error('no feature')
  const off = Object.keys(stored.rimOff ?? {}).filter((id) => stored.rimOff[id])
  if (off.length !== 0) throw new Error(`seat stayed off without a radius edit: ${JSON.stringify(stored.rimOff)}`)
  if (Number((after.verts ?? '').replace(/[^\d]/g, '')) < 35000) throw new Error(`the seat was not cut back: ${after.verts}`)
  log('PASS', `seat circle toggled off and on in one session; verts=${after.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
