import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Mouse path: click a hole in the 3D view with the fillet dialog open. The click
 * must mark that hole (yellow rim) and switch its seat circle off, so Apply
 * actually treats its rim. Finding a hole without the camera matrix is done by
 * probing the eight 45° directions at several radii — a real pointerdown per try.
 */
const port = Number(process.argv[2] ?? 9443)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-mouse.symcad')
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
  const one = await launch(port, 'disc-mouse')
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

  const before = await client.evaluate(`(() => ({
    off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
    on: document.querySelectorAll('.solid-feature-edge.on').length,
  }))()`)
  log('before click', JSON.stringify(before))

  const canvas = await client.evaluate(`(() => {
    const el = document.querySelector('.viewport-canvas canvas') || document.querySelector('canvas')
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  })()`)
  log('canvas', JSON.stringify(canvas))
  if (!canvas) throw new Error('no canvas')

  let hit = null
  const centerX = canvas.left + canvas.width / 2
  const centerY = canvas.top + canvas.height / 2
  const click = async (x, y) => {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  }
  for (const radius of [40, 80, 120, 160, 200, 240]) {
    for (let step = 0; step < 8 && !hit; step += 1) {
      const angle = (step / 8) * Math.PI * 2
      const x = centerX + Math.cos(angle) * radius
      const y = centerY + Math.sin(angle) * radius
      await click(x, y)
      await sleep(220)
      const after = await client.evaluate(`(() => ({
        off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
        on: document.querySelectorAll('.solid-feature-edge.on').length,
      }))()`)
      if (after.off > before.off) {
        hit = { x: Math.round(x), y: Math.round(y), radius, step, after }
        break
      }
    }
    if (hit) break
  }
  log('click hit', JSON.stringify(hit))
  if (!hit) throw new Error('no hole was marked by a 3D click')
  await shot('159-peles-klikskis-uz-cauruma.png')

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  if (after.edgeDebug.includes('csg')) throw new Error(`fell back to CSG: ${JSON.stringify(after.edgeDebug)}`)
  const stored = after.state?.[0]?.edgeFeature
  const rimOff = Object.keys(stored?.rimOff ?? {}).length
  if (!stored || rimOff < 1) throw new Error(`the clicked hole did not persist its seat-off state: ${JSON.stringify(stored)}`)
  if (stored.edges < 3) throw new Error(`the clicked rim was not saved (edges=${stored.edges})`)
  log('PASS', `mouse click marked a hole, seat off persisted, edges=${stored.edges}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
