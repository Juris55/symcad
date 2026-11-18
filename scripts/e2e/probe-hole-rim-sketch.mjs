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
  const one = await launch(9877, 'hole-rim-sketch')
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
  await cmd('circleCenter')
  await sleep(250)
  await canvasClick(0.5, 0.36)
  await canvasClick(0.517, 0.36)
  await sleep(350)
  await cmd('patternSketch')
  await sleep(300)
  await client.evaluate(`(() => { const input=document.querySelector('.sketch-foot .sketch-inline-field input[type="number"]'); input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'8'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
  await sleep(300)
  await canvasClick(0.5, 0.5)
  await sleep(700)
  // Extrude the sketch.
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 20000)
  await sleep(1400)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)

  // Edge command with only the hole-rim option; no edge picked.
  const beforeRim = await client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const match=/(\\d+)\\s*Virsotnes/i.exec(text); return match ? Number(match[1]) : 0 })()")
  await click('[data-tab="solid"]'); await sleep(250); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer')
  await sleep(700)
  const wall = {}
  await client.evaluate("window.__symcadT0 = Date.now(); window.__symcadPerf = {}")
  // Pick the outer rim (the longest edge), so the 2 mm edge chamfer and 3 mm
  // hole countersink are visible side by side.
  await client.evaluate(`(() => {
    const rows=[...document.querySelectorAll('.solid-feature-edge')]
    const longest=rows.sort((a,b)=>parseFloat(b.innerText)-parseFloat(a.innerText))[0]
    longest?.click(); return Boolean(longest)
  })()`)
  await sleep(500)
  wall.pick = await client.evaluate('(() => Date.now() - window.__symcadT0)()')
  await client.evaluate("window.__symcadTickT = Date.now()")
  await client.evaluate("(() => { const boxes=[...document.querySelectorAll('.solid-feature-check input')]; const box=boxes[0]; if(box && !box.checked) box.click(); return Boolean(box) })()")
  await sleep(500)
  wall.rimTick = await client.evaluate('(() => Date.now() - window.__symcadTickT)()')
  await client.evaluate("window.__symcadTickT = Date.now()")
  await client.evaluate(`(() => { const input=document.querySelector('.solid-hole-rim-radius input'); if(!input) return false; input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'3'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
  await sleep(700)
  wall.radiusEdit = await client.evaluate('(() => Date.now() - window.__symcadTickT)()')
  // One hole can carry its own head radius; the other seven keep the shared one.
  await client.evaluate("window.__symcadTickT = Date.now()")
  const rowEdit = await client.evaluate(`(() => {
    const input = document.querySelector('.solid-feature-rim-sizes .solid-feature-edge-row input')
    if (!input) return { ok: false, rows: document.querySelectorAll('.solid-feature-rim-sizes .solid-feature-edge-row').length }
    input.focus()
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    set.call(input,'4')
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
    input.blur()
    return { ok: true, rows: document.querySelectorAll('.solid-feature-rim-sizes .solid-feature-edge-row').length }
  })()`)
  await sleep(800)
  wall.rowEdit = await client.evaluate('(() => Date.now() - window.__symcadTickT)()')
  const rowValues = await client.evaluate("[...document.querySelectorAll('.solid-feature-rim-sizes .solid-feature-edge-row input')].map((input) => input.value)")
  log('individual hole radius', JSON.stringify({ rowEdit, rowValues, first: rowValues[0], others: rowValues.slice(1, 3) }))
  const disabled = await client.evaluate("Boolean(document.querySelector('.solid-feature-foot .sf-btn.accent')?.disabled)")
  log('hole rim apply disabled', disabled)
  await shot('118-caurumu-malas-ieklava-logs.png')
  await client.evaluate("window.__symcadApplyT = Date.now()")
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole rim applied', 25000)
  wall.apply = await client.evaluate('(() => Date.now() - window.__symcadApplyT)()')
  await sleep(1500)
  const afterRim = await client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const match=/(\\d+)\\s*Virsotnes/i.exec(text); return match ? Number(match[1]) : 0 })()")
  const perf = await client.evaluate('JSON.stringify(window.__symcadPerf)')
  log('hole rim vertices', JSON.stringify({ beforeRim, afterRim }))
  log('wall times', JSON.stringify(wall))
  log('perf', perf)
  await shot('119-caurumu-malas-ieklava.png')
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9877)
  process.exit(1)
}




