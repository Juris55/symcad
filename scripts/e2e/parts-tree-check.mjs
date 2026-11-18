/**
 * Checks the parts library translations, the left-hand feature tree, the
 * "New assembly" start card, sketch zoom, "edit sketch → rebuild" and the
 * centre rectangle / circle dimension / mirror workflow.
 *
 *   node scripts/e2e/parts-tree-check.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9620
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 260))
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const shot = async (name) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}
const start = async (language) => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists('.start-screen'), 'start', 15000)
  await sleep(500)
  if (language) {
    await client.evaluate(`(() => {
      const select=document.querySelector('.start-nav-language select')
      if(!select) return false
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(600)
  }
}
const dismissStart = async () => {
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(500)
}
const openLibrary = async () => {
  await client.evaluate(`(() => {
    const hit=[...document.querySelectorAll('button')].find((b)=>/bibliot|библиот|library/i.test(b.getAttribute('title')||''))
    hit?.click(); return Boolean(hit)
  })()`)
  await waitFor(async () => await exists('.library-modal'), 'library', 10000)
  await sleep(450)
}
const libraryNames = () => client.evaluate("(() => [...document.querySelectorAll('.library-card strong')].map((el)=>el.innerText.trim()))()")
const closeLibrary = async () => {
  await client.evaluate("(() => { document.querySelector('.library-modal header button')?.click(); return true })()")
  await waitFor(async () => !(await exists('.library-modal')), 'library closed')
  await sleep(350)
}
const drawCanvas = async (fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el=document.querySelector('.sketch-canvas svg'); if(!el) return null
    const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}
/** Horizontal span of the first rectangle in screen pixels. */
const rectSpan = () => client.evaluate(`(() => {
  const el=document.querySelector('.sketch-canvas svg polyline')
  if(!el) return 0
  const xs=(el.getAttribute('points')||'').trim().split(/\\s+/).map((pair)=>Number(pair.split(',')[0])).filter(Number.isFinite)
  return xs.length ? Math.max(...xs) - Math.min(...xs) : 0
})()`)

/** Page coordinates of the rectangle centre and all visible sketch circles. */
const sketchGeometry = () => client.evaluate(`(() => {
  const svg=document.querySelector('.sketch-canvas svg')
  const box=svg?.getBoundingClientRect() ?? { x:0, y:0 }
  const rect=document.querySelector('.sketch-canvas svg polyline')
  let centre=null
  if(rect){
    const pairs=(rect.getAttribute('points')||'').trim().split(/\\s+/).map((pair)=>pair.split(',').map(Number))
    const xs=pairs.map(([x])=>x); const ys=pairs.map(([,y])=>y)
    centre={ x:box.x + (Math.min(...xs)+Math.max(...xs))/2, y:box.y + (Math.min(...ys)+Math.max(...ys))/2 }
  }
  const circles=[...document.querySelectorAll('.sketch-canvas svg circle')]
    .filter((el)=>Number(el.getAttribute('r'))>6)
    .map((el)=>({ x:box.x + Number(el.getAttribute('cx')), y:box.y + Number(el.getAttribute('cy')), r:Number(el.getAttribute('r')) }))
  return { centre, circles }
})()`)

/** Click a page coordinate with the left mouse button. */
const clickPoint = async (x, y) => {
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
}

/** Click the middle of an element on the sketch canvas. */
const clickCanvasElement = async (selector) => {
  const box = await client.evaluate(`(() => {
    const el=document.querySelector(${JSON.stringify(selector)})
    if(!el) return null
    const r=el.getBoundingClientRect()
    return { x:r.x + r.width/2, y:r.y + r.height/2 }
  })()`)
  if (!box) return false
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
  return true
}

try {
  const one = await launch(port, 'parts-tree')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(650)

  /* ---- 1. library names in Latvian and English ------------------------- */
  await start('lv')
  await dismissStart()
  await openLibrary()
  const lvNames = await libraryNames()
  record('Bibliotēka: detaļu nosaukumi latviski', lvNames.some((name) => /Cilindriskais zobrats/i.test(name)) && lvNames.some((name) => /Skrūve|Uzgrieznis/i.test(name)), lvNames.slice(0, 6))
  await shot('76-biblioteka-lv.png')
  await closeLibrary()

  await start('en')
  await dismissStart()
  await openLibrary()
  const enNames = await libraryNames()
  record('Bibliotēka: detaļu nosaukumi angliski', enNames.some((name) => /Spur gear/i.test(name)) && enNames.some((name) => /Screw|Bolt|Nut/i.test(name)), enNames.slice(0, 6))
  record('Bibliotēka: nosaukumi mainās līdzi valodai', JSON.stringify(lvNames) !== JSON.stringify(enNames), { lv: lvNames[0], en: enNames[0] })

  /* ---- 2. tree on the left, dimensions on the right -------------------- */
  const inserted = await client.evaluate(`(() => {
    const card=[...document.querySelectorAll('.library-preset')].find((el)=>/Support bracket|Atbalsta/i.test(el.innerText||''))
    const button=card?.querySelector('.su-button')
    button?.click(); return Boolean(button)
  })()`)
  record('Bibliotēka: atbalsta kronšteins ievietots', inserted)
  await waitFor(async () => await exists('.tree-mesh'), 'mesh row', 15000)
  await sleep(1200)
  const layout = await client.evaluate(`(() => ({
    leftRows: document.querySelectorAll('.browser-panel .tree-feature-host .ft-row').length,
    leftParams: document.querySelectorAll('.browser-panel .ft-params input').length,
    rightTree: document.querySelectorAll('.properties-panel .feature-tree, .properties-panel .ft-row').length,
    rightSteps: document.querySelectorAll('.properties-panel .pb-step-list').length,
    rightDims: document.querySelectorAll('.properties-panel .property-heading').length,
  }))()`)
  record('Detaļas koks ir kreisajā panelī', layout.leftRows > 0, layout)
  record('Labajā panelī nav koka, tikai izmēri/iestatījumi', layout.rightTree === 0 && layout.rightSteps === 0 && layout.rightDims > 0, layout)
  await shot('77-detalas-koks-kreisa.png')

  await client.evaluate("(() => { document.querySelector('.browser-panel .tree-feature-host .ft-main')?.click(); return true })()")
  await sleep(500)
  const editable = await client.evaluate("(() => ({ inputs: document.querySelectorAll('.browser-panel .ft-params input').length, params: document.querySelector('.browser-panel .ft-params')?.innerText ?? '' }))()")
  record('Koku var rediģēt kreisajā panelī', editable.inputs > 0, editable)
  const beforeSummary = await client.evaluate("(() => document.querySelector('.browser-panel .ft-row .ft-summary')?.innerText ?? '')()")
  await client.evaluate(`(() => {
    const input=document.querySelector('.browser-panel .ft-params input')
    if(!input) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, String((Number(input.value)||10) + 4))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(1400)
  const edited = await client.evaluate("(() => ({ summary: document.querySelector('.browser-panel .ft-row .ft-summary')?.innerText ?? '', toast: [...document.querySelectorAll('.toast-message')].map((el)=>el.innerText.trim()).slice(-1)[0] ?? '' }))()")
  record('Izmaiņa kokā pārbūvē detaļu', edited.summary !== beforeSummary || /pārbūv|rebuild/i.test(edited.toast), { beforeSummary, ...edited })

  /* ---- 3. New assembly opens the component picker ---------------------- */
  await start('lv')
  await client.evaluate("(() => { document.querySelector('[data-action=\"card-new-assembly\"]')?.click(); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'assembly workspace')
  await sleep(900)
  const assembly = await client.evaluate(`(() => ({
    library: Boolean(document.querySelector('.library-modal')),
    insertTab: Boolean(document.querySelector('[data-tab="insert"].selected')),
    meshes: document.querySelectorAll('.tree-mesh').length,
    docs: document.querySelector('.tree-root')?.innerText ?? '',
  }))()`)
  record('Jauna montāža atver komponentu bibliotēku', assembly.library, assembly)
  record('Jauna montāža atver Insert cilni', assembly.insertTab, assembly)
  await shot('78-jauna-montaza-ar-biblioteku.png')
  await closeLibrary()

  /* ---- 4. sketch zoom + edit sketch → rebuild ------------------------- */
  await start('lv')
  await dismissStart()
  await click('[data-command="rect"]')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch pad')
  await sleep(450)
  await drawCanvas(0.36, 0.36)
  await drawCanvas(0.62, 0.62)
  const spanBefore = await rectSpan()
  await click('[data-tab="tools"]')
  await sleep(350)
  await click('[data-command="zoomIn"]')
  await sleep(500)
  const spanIn = await rectSpan()
  record('Dizains: tuvināt darbojas skicē', spanBefore > 0 && spanIn > spanBefore * 1.1, { spanBefore, spanIn })
  await click('[data-command="zoomOut"]')
  await sleep(500)
  const spanOut = await rectSpan()
  record('Dizains: attālināt darbojas skicē', spanOut < spanIn * 0.95, { spanIn, spanOut })
  await shot('79-skices-tuvinasana.png')

  // Create the solid from the rectangle, then reopen the sketch from the mesh.
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await click('.sketch-solid-create')
  await waitFor(async () => !(await exists('.sketch-canvas')), 'sketch closed after extrude', 20000)
  await sleep(900)
  await client.evaluate("(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length-1]?.click(); return rows.length })()")
  await sleep(650)
  const editButton = await client.evaluate("(() => { const b=[...document.querySelectorAll('.properties-panel .property-action')].find((el)=>/Rediģēt skici|Edit sketch/i.test(el.innerText||'')); const id=b?.getAttribute('data-sketch-id') ?? ''; b?.click(); return { found: Boolean(b), id } })()")
  record('Pēc izspiešanas ir poga “Rediģēt skici”', editButton.found, editButton)
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch reopened', 10000)
  await sleep(700)
  const link = await client.evaluate("(() => ({ panel: Boolean(document.querySelector('.sketch-solid-panel')), label: document.querySelector('.sketch-solid-create')?.innerText ?? '' }))()")
  record('Atvērtā skice ir saistīta ar detaļu', link.panel && /Pārbūvēt|Rebuild/i.test(link.label), link)
  const rowsBefore = await client.evaluate("document.querySelectorAll('.tree-mesh').length")
  await click('.sketch-solid-create')
  await waitFor(async () => !(await exists('.sketch-canvas')), 'sketch closed after rebuild', 20000)
  await sleep(700)
  const rebuilt = await client.evaluate("(() => ({ meshes: document.querySelectorAll('.tree-mesh').length, toast: [...document.querySelectorAll('.toast-message')].map((el)=>el.innerText.trim()).slice(-1)[0] ?? '' }))()")
  record('Pārbūve atjauno esošo detaļu, nevis veido jaunu', rebuilt.meshes === rowsBefore, { rowsBefore, ...rebuilt })

  /* ---- 5. centre rectangle + circle dimensions + mirror ---------------- */
  await start('lv')
  await dismissStart()
  await click('[data-command="rectCenter"]')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch for circles')
  await sleep(450)
  await drawCanvas(0.5, 0.5)
  await drawCanvas(0.66, 0.62)
  await click('[data-command="circle"]')
  await sleep(250)
  await drawCanvas(0.55, 0.5)
  await drawCanvas(0.56, 0.5)
  await sleep(400)

  const beforeDim = await sketchGeometry()
  // Dimension from the right side to the circle: click the side, then the rim.
  await click('[data-command="dimLinear"]')
  await sleep(300)
  await drawCanvas(0.66, 0.5)
  await drawCanvas(0.56, 0.5)
  await sleep(500)
  const dimCount = await client.evaluate("(() => document.querySelectorAll('.sketch-dimension').length)()")
  record('Skicē izmērs no malas līdz aplim izveidojas', dimCount === 1, { dimCount })

  await clickCanvasElement('.sketch-dimension-hit rect')
  await waitFor(async () => await exists('.sketch-calc-input'), 'dimension calculator', 8000)
  const calcBox = await client.evaluate(`(() => {
    const panel=document.querySelector('.sketch-calc')?.getBoundingClientRect()
    const apply=document.querySelector('.sketch-calc-apply')?.getBoundingClientRect()
    return { panelBottom: panel?.bottom ?? -1, applyBottom: apply?.bottom ?? -1, viewport: window.innerHeight }
  })()`)
  record('Izmēru kalkulatora apakšējā poga ir redzama', calcBox.applyBottom > 0 && calcBox.applyBottom <= calcBox.viewport - 2 && calcBox.panelBottom <= calcBox.viewport, calcBox)
  await client.evaluate(`(() => {
    const input=document.querySelector('.sketch-calc-input')
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, '10')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(250)
  await click('.sketch-calc-apply')
  await sleep(700)
  const afterDim = await sketchGeometry()
  const centreMoved = beforeDim.centre && afterDim.centre
    ? Math.hypot(afterDim.centre.x - beforeDim.centre.x, afterDim.centre.y - beforeDim.centre.y)
    : 999
  record('Izmērs no malas nemaina taisnstūra centru', centreMoved < 1.5, { centreMoved, before: beforeDim.centre, after: afterDim.centre })

  // Mirror twice: one circle becomes four, all with the same radius.
  await click('[data-command="selectSketch"]')
  await sleep(200)
  await drawCanvas(0.9, 0.14)
  await click('[data-command="mirrorSketch"]')
  await sleep(300)
  let geometry = await sketchGeometry()
  const source = geometry.circles[0]
  if (!source) throw new Error('circle not found before mirror')
  await clickPoint(source.x - source.r, source.y)
  await sleep(350)
  const selected = await client.evaluate("(() => { const c=[...document.querySelectorAll('.sketch-canvas svg circle')].find((el)=>Number(el.getAttribute('r'))>6); return c?.getAttribute('stroke') ?? '' })()")
  record('Spoguļošana: aplis ir atlasīts', /ffd166/i.test(selected), { stroke: selected })
  // Vertical axis far from the rectangle, so only the circle is mirrored.
  await clickPoint(geometry.centre.x, geometry.centre.y - 160)
  await clickPoint(geometry.centre.x, geometry.centre.y + 160)
  await sleep(650)
  geometry = await sketchGeometry()
  record('Spoguļošana: no viena apļa sanāk 2', geometry.circles.length === 2, { circles: geometry.circles.length })

  // Both circles stay selected; mirror them around a horizontal axis.
  await clickPoint(geometry.centre.x - 160, geometry.centre.y + 72)
  await clickPoint(geometry.centre.x + 160, geometry.centre.y + 72)
  await sleep(700)
  const mirrored = await sketchGeometry()
  const radii = mirrored.circles.map((circle) => circle.r)
  const sameSize = radii.length > 0 && radii.every((radius) => Math.abs(radius - radii[0]) < 0.6)
  record('Spoguļošana no viena apļa dod 4 vienāda izmēra apļus', mirrored.circles.length === 4 && sameSize, { circles: mirrored.circles.length, radii })
  await shot('80-spoguloti-4-apli.png')

  const panel = await client.evaluate(`(() => {
    const text=document.querySelector('.properties-panel')?.innerText ?? ''
    return { body: /Mounting plate|Pamatne/i.test(text), dimRows: document.querySelectorAll('.properties-panel .sketch-dims-row').length }
  })()`)
  record('Skices laikā labajā panelī ir izmēri, nevis ķermeņa izmēri', panel.dimRows > 0 && !panel.body, panel)

  // The on-canvas ✕ removes the dimension.
  await clickCanvasElement('.sketch-dim-delete rect')
  await sleep(500)
  const dimsAfterDelete = await client.evaluate("(() => document.querySelectorAll('.sketch-dimension').length)()")
  record('Izmēru var izdzēst uzreiz uz skices', dimsAfterDelete === 0, { dimsAfterDelete })

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 8000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  try { if (client) await shot('99-parts-tree-error.png') } catch { /* ignore */ }
  if (child) await exitChild(child, 2500)
  killApp(port)
  process.exit(1)
}
