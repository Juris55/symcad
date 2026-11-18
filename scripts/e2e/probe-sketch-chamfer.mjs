import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const shot = async (name) => {
  await sleep(500)
  const r = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}`, Buffer.from(r.data, 'base64'))
}
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}

try {
  const one = await launch(9876, 'sketch-chamfer')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate(`(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()`)
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(700)
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(500)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.66, 0.5)
  await sleep(400)
  // Sketch header: actions[1] opens the solid panel; first operation is Extrude.
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 20000)
  await sleep(1400)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer')
  await sleep(700)
  const edges = await client.evaluate("document.querySelectorAll('.solid-feature-edge').length")
  await client.evaluate("(() => { document.querySelector('.solid-feature-edge')?.click(); return true })()")
  await sleep(400)
  await client.evaluate(`(() => { const input=document.querySelector('[data-field="size"]'); input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'3'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
  await sleep(800)
  await shot('116-skice-skautne-3mm.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'chamfer applied', 25000)
  await sleep(1500)
  await shot('117-skice-skautne-3mm-piemerota.png')
  log('sketch chamfer edges', edges)
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9876)
  process.exit(1)
}

