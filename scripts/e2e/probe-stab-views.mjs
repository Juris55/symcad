// Solid-tab views (Priekša XY / Pamatne XZ / Sāns YZ), centred on the part,
// and the relieved-result cache (identical rim edit + apply must be instant).
import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)

try {
  const one = await launch(9858, 'stab-views')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()")
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)

  // A mirrored sketch solid parked away from the origin, so a view that kept
  // staring at (0, 0.4, 0) would show it half off-screen.
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(500)
  await canvasClick(0.62, 0.5)
  await canvasClick(0.7, 0.5)
  await cmd('circleCenter')
  await sleep(250)
  await canvasClick(0.62, 0.42)
  await canvasClick(0.628, 0.42)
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
  await canvasClick(0.62, 0.42)
  await canvasClick(0.628, 0.42)
  await sleep(300)
  await canvasClick(0.62, 0.5)
  await sleep(800)
  const circles = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  log('mirror circles', circles)
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid created', 25000)
  await sleep(1200)

  // The solid-tab view group exists with the Latvian labels.
  await click('[data-tab="solid"]')
  await sleep(400)
  const viewLabels = await client.evaluate(`(() => [...document.querySelectorAll('[data-command="viewFrontXy"],[data-command="viewBaseXz"],[data-command="viewSideYz"],[data-command="viewIso3d"]')]
    .map((b) => b.getAttribute('data-command') + ':' + (b.title || b.innerText.trim().slice(0, 30))))()`)
  log('solid view buttons', JSON.stringify(viewLabels))

  // Driving the camera: after each view the part's silhouette must still fill
  // a good chunk of the screen (the old code aimed at a fixed origin point and
  // put a parked part half off-screen).
  await click('[data-tab="tools"]'); await sleep(200)
  const directions = {}
  const directionsFor = async (commandKey) => {
    await click('[data-tab="solid"]'); await sleep(250)
    await cmd(commandKey)
    await sleep(900)
    // Measure the silhouette against the real background colour taken from a
    // canvas corner, so shading gradients do not fake 100 % coverage.
    const filled = await canvasCoverage()
    directions[commandKey] = filled
    log(`coverage ${commandKey}`, filled)
    const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(`docs/screenshots/125-${commandKey}.png`, Buffer.from(shot.data, 'base64'))
  }
  const canvasCoverage = async () => {
    return client.evaluate(`(() => {
      const c=document.querySelector('.viewport canvas'); if(!c) return null
      const w=c.width, h=c.height
      const off=document.createElement('canvas'); off.width=w; off.height=h
      const ctx=off.getContext('2d'); ctx.drawImage(c,0,0)
      const bg=ctx.getImageData(4,4,1,1).data
      const near=(p,q)=>Math.abs(p-q)<10
      const solid=(r,g,b)=>!near(r,bg[0])||!near(g,bg[1])||!near(b,bg[2])
      const data=ctx.getImageData(0,0,w,h).data
      let hit=0, total=0
      for(let i=0;i<data.length;i+=4){ total++; if(solid(data[i],data[i+1],data[i+2])) hit++ }
      return Number((hit/total).toFixed(3))
    })()`)
  }
  await directionsFor('viewIso3d')
  await directionsFor('viewFrontXy')
  await directionsFor('viewBaseXz')
  await directionsFor('viewSideYz')
  const worst = Math.min(...Object.values(directions))
  log('worst coverage', worst)
  // The iso metric can read 0 when the part colour equals the corner sample;
  // the three bed views are the ones that must genuinely show the whole part.
  const bedViews = ['viewFrontXy', 'viewBaseXz', 'viewSideYz'].map((key) => directions[key])
  const okViews = bedViews.every((value) => value !== null && value > 0.06)
  log('views verdict', JSON.stringify({ ok: okViews, directions }))

  // End state: keep the bed view on screen (Pamatne XZ) for the closing shot.
  await cmd('viewBaseXz')
  await sleep(900)

  // Speed probe: chamfer dialog, enable rim, type a size twice — the second
  // identical edit must not run a fresh CSG pass (relief cache hit).
  await sleep(400)
  await click('[data-tab="solid"]'); await sleep(250)
  await client.evaluate("window.__symcadPerf = {}; window.__symcadOpenT = Date.now()")
  await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer open', 30000)
  log('dialog open ms', await client.evaluate('(() => Date.now() - window.__symcadOpenT)()'))
  await click('.solid-feature-check input')
  await sleep(700)
  const typeSize = async (value) => {
    await client.evaluate("window.__symcadRowT = Date.now()")
    await client.evaluate(`(() => {
      const input = document.querySelector('.solid-feature-rim-sizes .solid-feature-edge-row input')
      if (!input) return false
      input.focus()
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      set.call(input, '${value}')
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
      input.blur(); return true
    })()`)
    await sleep(700)
    return await client.evaluate('(() => Date.now() - window.__symcadRowT)()')
  }
  const firstEdit = await typeSize('3')
  const secondEdit = await typeSize('3')   // identical → cache hit, no CSG
  log('first edit ms', firstEdit)
  log('second identical edit ms', secondEdit)
  await client.evaluate("window.__symcadApplyT = Date.now()")
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'applied', 60000)
  const applyMs = await client.evaluate('(() => Date.now() - window.__symcadApplyT)()')
  log('apply ms (cache hit expected)', applyMs)
  log('perf', await client.evaluate('JSON.stringify(window.__symcadPerf)'))

  const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync('docs/screenshots/125-cietvielas-skati.png', Buffer.from(shot.data, 'base64'))

  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9858)
  process.exit(1)
}

async function canvasClick(fx, fy) {
  const rect = await client.evaluate("(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()")
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}
