// Reproduce the user's mirrored 8-hole disc and measure the chamfer + rim path.
import { writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate("(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}
const viewportClick = async (fx, fy) => {
  const rect = await client.evaluate("(() => { const el=document.querySelector('.viewport'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(600)
  return { x, y }
}

try {
  const one = await launch(9855, 'mirror-slow')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()")
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)

  // Sketch: big circle + small circle, then Mirror with count 8 (the user's path).
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(500)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.62, 0.5)
  await cmd('circleCenter')
  await sleep(250)
  await canvasClick(0.5, 0.34)
  await canvasClick(0.515, 0.34)
  await sleep(350)
  await cmd('mirrorSketch')
  await sleep(300)
  await client.evaluate(`(() => {
    const input=[...document.querySelectorAll('.sketch-foot .sketch-inline-field input[type="number"]')][0]
    if(!input) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'8'); input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(300)
  await canvasClick(0.5, 0.34)
  await canvasClick(0.515, 0.34)
  await sleep(300)
  await canvasClick(0.5, 0.5)
  await sleep(800)
  const circles = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  log('mirror circles', circles)

  // Extrude the mirrored sketch.
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 25000)
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1200)
  const vertices = await client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const m=/(\\d+)\\s*Virsotnes/i.exec(text); return m ? Number(m[1]) : 0 })()")
  log('solid vertices', vertices)

  // Chamfer dialog: open timing + edge count.
  await client.evaluate("window.__symcadPerf = {}; window.__symcadOpenT = Date.now()")
  await click('[data-tab="solid"]'); await sleep(250); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer open', 30000)
  log('dialog open ms', await client.evaluate('(() => Date.now() - window.__symcadOpenT)()'))
  const edgeCount = await client.evaluate("document.querySelectorAll('.solid-feature-edge').length")
  log('edge rows', edgeCount)

  // Try picking the outer rim in the 3D view, like the user wants to.
  await client.evaluate("window.__symcadPickT = Date.now()")
  const picks = []
  for (const [fx, fy] of [[0.12, 0.5], [0.88, 0.5], [0.5, 0.12], [0.5, 0.88], [0.18, 0.18], [0.82, 0.82]]) {
    await viewportClick(fx, fy)
    const selected = await client.evaluate("document.querySelectorAll('.solid-feature-edge-row.on, .solid-feature-edge.on').length + Number(document.querySelector('.solid-feature-edges-count')?.textContent?.match(/\\d+/)?.[0] ?? 0)")
    picks.push({ fx, fy, selected })
  }
  log('3d pick attempts', JSON.stringify(picks))
  log('pick ms', await client.evaluate('(() => Date.now() - window.__symcadPickT)()'))

  // Fall back to the edge list if the clicks missed the rim.
  const selectedNow = await client.evaluate("document.querySelectorAll('.solid-feature-edge-row.on, .solid-feature-edge.on').length")
  if (!selectedNow) {
    await client.evaluate(`(() => {
      const rows=[...document.querySelectorAll('.solid-feature-edge')]
      const longest=rows.sort((a,b)=>parseFloat(b.innerText)-parseFloat(a.innerText))[0]
      longest?.click(); return Boolean(longest)
    })()`)
    await sleep(800)
  }
  const selectedAfter = await client.evaluate("document.querySelectorAll('.solid-feature-edge-row.on, .solid-feature-edge.on').length")
  log('selected after list fallback', selectedAfter)

  // Enable the screw-head relief and give every hole its own radius.
  await client.evaluate("window.__symcadTickT = Date.now()")
  await client.evaluate("(() => { const boxes=[...document.querySelectorAll('.solid-feature-check input')]; const box=boxes[0]; if(box && !box.checked) box.click(); return Boolean(box) })()")
  await sleep(700)
  log('rim tick ms', await client.evaluate('(() => Date.now() - window.__symcadTickT)()'))
  for (let row = 0; row < 8; row += 1) {
    await client.evaluate("window.__symcadTickT = Date.now()")
    await client.evaluate(`(() => {
      const input = document.querySelectorAll('.solid-feature-rim-sizes .solid-feature-edge-row input')[${row}]
      if (!input) return false
      input.focus()
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      set.call(input, '${3 + row * 0.5}')
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
      input.blur(); return true
    })()`)
    await sleep(600)
    log(`row ${row + 1} ms`, await client.evaluate('(() => Date.now() - window.__symcadTickT)()'))
  }
  await sleep(600)
  await client.evaluate("window.__symcadApplyT = Date.now()")
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'applied', 60000)
  log('apply ms', await client.evaluate('(() => Date.now() - window.__symcadApplyT)()'))
  log('perf', await client.evaluate('JSON.stringify(window.__symcadPerf)'))
  const after = await client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const m=/(\\d+)\\s*Virsotnes/i.exec(text); return m ? Number(m[1]) : 0 })()")
  log('after vertices', after)

  // Slow-build lines from the app log.
  try {
    const logText = readFileSync(join(outDir, 'profile-mirror-slow', 'symcad-app.log'), 'utf8')
    log('slow entries', JSON.stringify(logText.split(/\r?\n/).filter((line) => line.includes('slow')).slice(-8)))
  } catch (error) { log('slow log read failed', String(error)) }

  const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync('docs/screenshots/123-mirror-8-caurumi-pec-noapalosanas.png', Buffer.from(shot.data, 'base64'))

  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9855)
  process.exit(1)
}
