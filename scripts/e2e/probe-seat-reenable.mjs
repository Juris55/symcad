import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The reported gap: switching a hole's seat OFF worked, switching it back ON
 * did not. Real mouse click on a hole → seat off + rim picked; then the row's
 * yellow circle again → the seat must come back and stay applied.
 */
const port = Number(process.argv[2] ?? 9455)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-reenable.symcad')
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
  const one = await launch(port, 'disc-reenable')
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
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.su-commandbar-button')].find((b) => /apakš/i.test((b.innerText || '').trim()))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(600)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1800)

  const canvas = await client.evaluate(`(() => {
    const el = document.querySelector('.viewport-canvas canvas') || document.querySelector('canvas')
    const rect = el?.getBoundingClientRect()
    return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null
  })()`)
  const click = async (x, y) => {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  }
  const seats = () => client.evaluate(`(() => ({
    off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
    on: document.querySelectorAll('.solid-hole-rim-card[data-seat=on]').length,
    builds: window.__symcadBuilds ?? 0,
    offHoles: [...document.querySelectorAll('.solid-hole-rim-card[data-seat=off]')].map((c) => c.dataset.hole),
  }))()`)

  // Mark a hole with the mouse (seat off + rim picked).
  const centerX = canvas.left + canvas.width / 2
  const centerY = canvas.top + canvas.height / 2
  let marked = null
  for (const radius of [40, 80, 120, 160, 200, 240]) {
    for (let step = 0; step < 8 && !marked; step += 1) {
      await click(centerX + Math.cos((step / 8) * Math.PI * 2) * radius, centerY + Math.sin((step / 8) * Math.PI * 2) * radius)
      await sleep(220)
      const state = await seats()
      if (state.off > 0) marked = state
    }
    if (marked) break
  }
  log('marked', JSON.stringify(marked))
  if (!marked) throw new Error('no hole was marked by a 3D click')
  await shot('162-caurums-izslegts.png')

  // Switch it back ON with the row's yellow circle.
  const hole = marked.offHoles[0]
  const reenabled = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.solid-hole-rim-card')].find((c) => c.dataset.hole === ${JSON.stringify(hole)})
    card?.querySelector('.solid-hole-rim-toggle')?.click()
    return Boolean(card)
  })()`)
  log('re-enable clicked', reenabled)
  await sleep(1800)
  const afterOn = await seats()
  log('after re-enable', JSON.stringify(afterOn))
  if (afterOn.off !== 0) throw new Error(`seat circle did not switch back on: ${JSON.stringify(afterOn)}`)
  if (afterOn.builds <= marked.builds) throw new Error('switching the seat on did not refresh the preview')
  await shot('163-caurums-atkal-ieslegts.png')

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  const stored = after.state?.[0]?.edgeFeature
  if (!stored) throw new Error('no feature after apply')
  const off = Object.entries(stored.rimOff ?? {}).filter(([, value]) => value)
  if (off.length !== 0) throw new Error(`seat stayed off after switching it on: ${JSON.stringify(stored.rimOff)}`)
  log('PASS', `seat switched off and back on; off entries=${off.length} verts=${after.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
