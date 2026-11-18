import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Yellow circle in the 3D view: first click switches the hole's counterbore off
 * (and marks its rim), the second click on the same hole must switch it back on.
 */
const port = Number(process.argv[2] ?? 9458)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-3d-toggle.symcad')
copyFileSync(source, local)
let client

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
  marked: document.querySelectorAll('.solid-feature-edge.on').length,
  builds: window.__symcadBuilds ?? 0,
  rimOff: window.symcadDebugState?.()?.dialog?.rimOff ?? null,
}))()`)

try {
  const one = await launch(port, 'disc-3d-toggle')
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
  const centerX = canvas.left + canvas.width / 2
  const centerY = canvas.top + canvas.height / 2

  let spot = null
  for (const radius of [40, 80, 120, 160, 200, 240]) {
    for (let step = 0; step < 8 && !spot; step += 1) {
      const x = centerX + Math.cos((step / 8) * Math.PI * 2) * radius
      const y = centerY + Math.sin((step / 8) * Math.PI * 2) * radius
      await click(x, y)
      await sleep(220)
      if ((await seats()).off > 0) spot = { x, y }
    }
    if (spot) break
  }
  log('first click', JSON.stringify({ spot, ...(await seats()) }))
  if (!spot) throw new Error('no hole was switched off by a click')
  const afterOff = await seats()

  // Same spot again: the counterbore must come back.
  await click(spot.x, spot.y)
  await sleep(1800)
  const afterOn = await seats()
  log('second click', JSON.stringify(afterOn))
  log('pick log', JSON.stringify(await client.evaluate('window.__pickLog ?? null')))
  if (afterOn.off !== 0) throw new Error(`second click did not switch the seat back on: ${JSON.stringify(afterOn)}`)
  if (afterOn.builds <= afterOff.builds) throw new Error('second click did not refresh the preview')
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, '165-3d-aplis-ieslegt.png'), Buffer.from(image.data, 'base64'))

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  const stored = after.state?.[0]?.edgeFeature
  const off = Object.entries(stored?.rimOff ?? {}).filter(([, value]) => value)
  if (off.length !== 0) throw new Error(`seat stayed off: ${JSON.stringify(stored?.rimOff)}`)
  log('PASS', `3D circle toggled off and on; verts=${after.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
