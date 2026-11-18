/**
 * End-to-end check for the interactive hole command: click the part to place
 * a hole, edit its edge distances, preview it, apply, reopen it, move it and
 * delete it again.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9860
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
const cmd = (key) => click(`[data-command="${key}"]`)
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
}
const setField = (selector, value) => client.evaluate(`(() => {
  const input=document.querySelector(${JSON.stringify(selector)})
  if(!input) return false
  input.focus()
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  input.blur(); return true
})()`)
const viewportClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.viewport'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  const hit = await client.evaluate(`(() => { const el=document.elementFromPoint(${x}, ${y}); return el ? el.tagName + '|' + el.className + '|' + (el.outerHTML||'').slice(0,160) : '' })()`)
  log('viewport hit', JSON.stringify({ x, y, hit, rect }))
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(900)
  return true
}
const meshVertices = () => client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const match=/(\\d+)\\s*Virsotnes/i.exec(text); return match ? Number(match[1]) : 0 })()")

try {
  const one = await launch(port, 'hole-editor')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(650)
  await client.evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    setter.call(select,'lv'); select.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(550)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(650)

  // Plate 120 x 20 x 80.
  await click('[data-tab="solid"]')
  await sleep(300)
  // The Solid tab itself must offer "Detaļu veidotājs" as a button.
  const builderButton = await client.evaluate(`(() => {
    const button = document.querySelector('[data-command="partBuilder"]')
    return button ? { text: (button.innerText || '').trim(), title: button.getAttribute('title') } : null
  })()`)
  await client.evaluate("(() => { document.querySelector('[data-command=\"partBuilder\"]')?.click(); return true })()")
  await waitFor(async () => await exists('.part-builder-modal'), 'builder from solid tab')
  await sleep(350)
  const builderTitle = await client.evaluate("(() => document.querySelector('.part-builder-modal')?.innerText ?? '')()")
  record('Cietvielas cilnē ir poga Detaļu veidotājs', Boolean(builderButton) && /Detaļu veidotājs/.test(`${builderButton?.text} ${builderButton?.title}`) && /Detaļu veidotājs/.test(builderTitle), { builderButton, builderTitle: builderTitle.slice(0, 80) })
  await shot('122-detalju-veidotajs-cietvielas.png')
  await client.evaluate("(() => { [...document.querySelectorAll('.part-builder-modal button')].find((b) => /Atcelt|Cancel/i.test(b.innerText || ''))?.click(); return true })()")
  await waitFor(async () => !(await exists('.part-builder-modal')), 'builder closed')
  await sleep(300)
  await cmd('primitiveBox')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
    const values=[120,20,80]
    inputs.slice(0,3).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,String(values[index])); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); input.blur() })
    return inputs.length
  })()`)
  await sleep(1600)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'plate')
  await sleep(1100)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)
  const plateBase = await meshVertices()

  // Open Hole and click the top face.
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole dialog')
  await sleep(600)
  const dialog = await client.evaluate(`(() => {
    const dock=document.querySelector('.solid-feature-dock')?.getBoundingClientRect()
    const foot=document.querySelector('.solid-feature-foot')?.getBoundingClientRect()
    const apply=document.querySelector('.solid-feature-foot .sf-btn.accent')?.getBoundingClientRect()
    return { dockTop: dock?.top ?? -1, dockBottom: dock?.bottom ?? -1, footBottom: foot?.bottom ?? -1, applyTop: apply?.top ?? -1, applyBottom: apply?.bottom ?? -1, viewport: window.innerHeight }
  })()`)
  record('Caurumu logā redzamas apakšējās pogas', dialog.dockTop >= 0 && dialog.footBottom <= dialog.viewport && dialog.applyBottom <= dialog.viewport && dialog.applyTop > 0, dialog)
  const clicked = await viewportClick(0.5, 0.48)
  await sleep(500)
  const debug = await client.evaluate(`(() => { const layer=document.querySelector('.solid-feature-layer'); return { point: layer?.getAttribute('data-hole-point'), holes: layer?.getAttribute('data-holes') } })()`)
  log('hole debug', JSON.stringify(debug))
  await waitFor(async () => await exists('.solid-hole-row'), 'hole added by click', 8000)
  const placed = await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-hole-row').length,
    offsets: [...document.querySelectorAll('[data-field="offsetX"], [data-field="offsetZ"]')].map((el)=>el.value),
    edges: [...document.querySelectorAll('.solid-hole-edges input')].map((el)=>el.value),
  }))()`)
  record('Klikšķis uz detaļas pievieno caurumu', clicked && placed.rows === 1, placed)
  record('Caurumam ir pozīcija no malām', placed.edges.length === 4 && placed.edges.every((value) => Number(value) > 0), placed)

  // Type edge distances, switch on a thread and pick M8.
  await setField('.solid-hole-edges .solid-feature-field:nth-child(1) input', 30)
  await setField('.solid-hole-edges .solid-feature-field:nth-child(3) input', 20)
  await sleep(500)
  // Thread controls live on the Thread tab.
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((el)=>/Vītne|Thread/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(350)
  await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
  await sleep(350)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M8'); b?.click(); return Boolean(b) })()")
  await sleep(600)
  const threadEnabled = await client.evaluate("Boolean(document.querySelector('.solid-feature-check input')?.checked)")
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((el)=>/Caurums|Hole/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(350)
  const sizeValue = await client.evaluate("document.querySelector('[data-field=\"size\"]')?.value ?? ''")
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((el)=>/Noviet|Position/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(350)
  const edited = await client.evaluate(`(() => ({
    offsetX: document.querySelector('[data-field="offsetX"]')?.value,
    offsetZ: document.querySelector('[data-field="offsetZ"]')?.value,
    size: ${JSON.stringify(sizeValue)},
    thread: ${JSON.stringify(threadEnabled)},
  }))()`)
  record('Malu izmēri maina cauruma pozīciju', Math.abs(Number(edited.offsetX) - (30 - 60)) < 0.1 && Math.abs(Number(edited.offsetZ) - (20 - 40)) < 0.1, edited)
  record('Vītni var ieslēgt un izvēlēties M8', edited.thread && Number(edited.size) === 8, edited)
  await shot('88-caurums-ar-malam-un-vitni.png')

  // Apply, then reopen and check the hole is stored/editable.
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole applied', 20000)
  await sleep(1200)
  const withHole = await meshVertices()
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole reopened')
  await sleep(650)
  const reopened = await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-hole-row').length,
    text: document.querySelector('.solid-hole-row')?.innerText ?? '',
  }))()`)
  record('Uzliktais caurums atveras rediģēšanai', reopened.rows === 1, reopened)
  // Move it, then apply.
  await setField('.solid-hole-edges .solid-feature-field:nth-child(1) input', 45)
  await sleep(500)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole moved', 20000)
  await sleep(1100)
  const moved = await meshVertices()
  record('Caurumu var pārvietot un pārbūvēt', moved > 0 && moved !== withHole, { before: withHole, after: moved })

  // Blind hole from the bottom with an explicit depth.
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'blind hole open')
  await sleep(650)
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((el)=>/Caurums|Hole/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(400)
  await client.evaluate(`(() => {
    const labels=[...document.querySelectorAll('.solid-feature-check')]
    const through=labels.find((label)=>/Cauri|Through/i.test(label.innerText||''))
    through?.querySelector('input')?.click()
    return labels.map((label)=>label.innerText)
  })()`)
  await sleep(500)
  const depthVisible = await exists('[data-field="depth"]')
  const blindDebug = await client.evaluate(`(() => ({
    checks: [...document.querySelectorAll('.solid-feature-check')].map((label)=>({ text: label.innerText, on: label.querySelector('input')?.checked })),
    fields: [...document.querySelectorAll('[data-field]')].map((el)=>el.getAttribute('data-field')),
    depth: document.querySelector('[data-field="depth"]')?.value ?? '',
  }))()`)
  log('blind debug', JSON.stringify(blindDebug))
  await client.evaluate(`(() => {
    const input=document.querySelector('[data-field="depth"]')
    if(!input) return false
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, '7')
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    return true
  })()`)
  await sleep(500)
  await client.evaluate(`(() => {
    const groups=[...document.querySelectorAll('.solid-feature-choice')]
    const group=groups.find((el)=>/Urbt no|Drill from/i.test(el.innerText||''))
    const button=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Apakš|Bottom/i.test(el.innerText||''))
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(800)
  await shot('91-caurums-ar-dzilumu.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'blind hole applied', 20000)
  await sleep(1100)
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'blind hole reopen')
  await sleep(700)
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')].find((el)=>/Caurums|Hole/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(400)
  const blind = await client.evaluate(`(() => ({
    depth: document.querySelector('[data-field="depth"]')?.value ?? '',
    fromBottom: (() => {
      const groups=[...document.querySelectorAll('.solid-feature-choice')]
      const group=groups.find((el)=>/Urbt no|Drill from/i.test(el.innerText||''))
      return [...(group?.querySelectorAll('button') ?? [])].some((el)=>/Apakš|Bottom/i.test(el.innerText||'') && el.classList.contains('on'))
    })(),
    options: document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-options'),
    specs: document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-specs'),
  }))()`)
  record('Caurumu var veidot no apakšas ar noteiktu dziļumu', depthVisible && Number(blind.depth) === 7 && blind.fromBottom, blind)
  await click('.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
  await sleep(400)

  // Reopen, delete the hole and apply: the hole list is empty and the plate is solid again.
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole third open')
  await sleep(600)
  await click('.solid-hole-delete')
  await sleep(400)
  const rowsAfterDelete = await client.evaluate("document.querySelectorAll('.solid-hole-row').length")
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole deleted', 20000)
  await sleep(1100)
  const plate = await meshVertices()
  record('Caurumu var izdzēst no saraksta', rowsAfterDelete === 0 && plate > 0 && plate === plateBase, { rowsAfterDelete, plate, plateBase })
  await shot('89-caurums-izdzesh.png')

  // A bolt circle of eight holes at a fixed radius from the part centre.
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'ring hole open')
  await sleep(650)
  const ringBefore = await client.evaluate("document.querySelectorAll('.solid-hole-row').length")
  log('ring before', ringBefore)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.solid-ring-grid input')]
    if(inputs.length < 2) return false
    const values=['8','30']
    inputs.slice(0,2).forEach((input,index)=>{
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, values[index])
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
    })
    return true
  })()`)
  await sleep(500)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-ring-grid .sf-btn')][0]; b?.click(); return Boolean(b) })()")
  await sleep(700)
  const ringRows = await client.evaluate("document.querySelectorAll('.solid-hole-row').length")
  const ringPositions = await client.evaluate("[...document.querySelectorAll('.solid-hole-row small')].map((el)=>el.innerText)")
  const ringRadii = ringPositions.map((text) => {
    const match = /(-?[\d.,]+),\s*(-?[\d.,]+)/.exec(text)
    if (!match) return -1
    return Math.hypot(Number(match[1].replace(',', '.')), Number(match[2].replace(',', '.')))
  })
  record('Apļa caurumi atrodas uz rādiusa, nevis centrā', ringRows === 8 && new Set(ringPositions).size >= 6 && ringRadii.every((radius) => Math.abs(radius - 30) < 0.6), { ringRows, ringPositions, ringRadii })
  // A head style chosen after the bolt circle must reach every hole.
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(400)
  await client.evaluate(`(() => { const groups=[...document.querySelectorAll('.solid-feature-choice')]; const group=groups.find((el)=>/Cauruma tips|Hole type/i.test(el.innerText||'')); const b=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Konusiegremd|Countersink/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(600)
  await client.evaluate("document.querySelector('.solid-relief-all')?.click()")
  await sleep(600)
  const reliefCount = await client.evaluate("Number(document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-relief') ?? 0)")
  record('Konusiegremdējums attiecas uz visiem 8 caurumiem', reliefCount === 8, { reliefCount })
  // Per-hole head size, then the explicit "apply to all" action.
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
  await sleep(350)
  await client.evaluate("document.querySelector('.solid-hole-row .solid-hole-main')?.click()")
  await sleep(400)
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(400)
  await client.evaluate(`(() => {
    const input=document.querySelector('[data-field="headDiameter"]')
    if(!input) return false
    input.focus()
    const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    set.call(input,'18'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(600)
  const perHoleHeads = await client.evaluate("document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-heads') ?? ''")
  const perHoleValues = perHoleHeads.split(',')
  record('Var mainīt viena cauruma iegremdējuma diametru', perHoleValues[0] === '18' && perHoleValues.slice(1).every((value) => value !== '18'), { perHoleHeads })
  await client.evaluate("document.querySelector('.solid-relief-all')?.click()")
  await sleep(600)
  const allHeads = await client.evaluate("document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-heads') ?? ''")
  record('Iegremdējuma diametru var piemērot visiem uzreiz', allHeads.split(',').every((value) => value === '18'), { allHeads })
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
  await sleep(350)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'ring applied', 25000)
  await sleep(1400)
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'ring reopen')
  await sleep(700)
  const ringReopen = await client.evaluate("document.querySelectorAll('.solid-hole-row').length")
  record('Apļveida izvietojums izveido 8 caurumus noteiktā rādiusā', ringRows === 8 && ringReopen === 8, { ringRows, ringReopen })
  await shot('92-astoni-caurumi-apli.png')
  await click('.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
  await sleep(400)

  // A hole in a side wall: pick the front face, give it a height, apply and
  // reopen it. This is the workflow that used to have no controls at all.
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'side hole open')
  await sleep(650)
  // Clear the bolt circle one row at a time, then build one side hole.
  for (let index = 0; index < 12; index += 1) {
    const removed = await client.evaluate("(() => { const b=document.querySelector('.solid-hole-delete'); b?.click(); return Boolean(b) })()")
    if (!removed) break
    await sleep(150)
  }
  await sleep(400)
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')][1]; b?.click(); return Boolean(b) })()`)
  await sleep(400)
  const sidePicked = await client.evaluate(`(() => {
    const groups=[...document.querySelectorAll('.solid-feature-choice')]
    const group=groups.find((el)=>/Urbt no|Drill from/i.test(el.innerText||''))
    const button=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Priekša|Front/i.test(el.innerText||''))
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(450)
  const sideChosen = await client.evaluate("[...document.querySelectorAll('.solid-face-segment button.on')].map((b)=>b.innerText)")
  await client.evaluate(`(() => { const b=[...document.querySelectorAll('.solid-tabs button')][0]; b?.click(); return Boolean(b) })()`)
  await sleep(400)
  const sideState = await client.evaluate(`(() => ({
    fields: [...document.querySelectorAll('[data-field]')].map((el)=>el.getAttribute('data-field')),
    hasHeight: Boolean(document.querySelector('[data-field="offsetY"]')),
    hasAlong: Boolean(document.querySelector('[data-field="offsetZ"]')),
  }))()`)
  log('side state', JSON.stringify({ sideChosen, ...sideState }))
  record('Sānu caurumam var izvēlēties priekšējo virsmu un augstumu', sidePicked && sideChosen.some((text) => /Priekša|Front/i.test(text)) && sideState.hasHeight && !sideState.hasAlong, { sideChosen, ...sideState })
  const sideEdges = await client.evaluate(`(() => {
    const fields=[...document.querySelectorAll('.solid-hole-edges .solid-feature-field')]
    const labels=fields.map((field)=>field.querySelector('span')?.innerText ?? '')
    const inputs=fields.map((field)=>field.querySelector('input'))
    const write=(input,value)=>{
      if(!input) return
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, value)
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      input.blur()
    }
    write(inputs[0], '20')
    write(inputs[2], '10')
    return labels
  })()`)
  await sleep(600)
  const sideOffsets = await client.evaluate(`(() => ({
    x: document.querySelector('[data-field="offsetX"]')?.value,
    y: document.querySelector('[data-field="offsetY"]')?.value,
  }))()`)
  record('Sānu caurumu var novietot pēc attāluma no malām', sideEdges.length === 4 && sideEdges.some((text) => /Augš|Top/i.test(text)) && Math.abs(Number(sideOffsets.x) - (20 - 60)) < 0.1 && Math.abs(Number(sideOffsets.y) - (10 - 10)) < 0.1, { sideEdges, sideOffsets })
  // A side hole must accept a screw-head relief too.
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(400)
  await client.evaluate(`(() => { const groups=[...document.querySelectorAll('.solid-feature-choice')]; const group=groups.find((el)=>/Cauruma tips|Hole type/i.test(el.innerText||'')); const b=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Konusiegremd|Countersink/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(500)
  for (const [key, value] of [['headDiameter', '14'], ['headDepth', '3']]) {
    await client.evaluate(`(() => { const input=document.querySelector('[data-field="${key}"]'); if(!input) return false; input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'${value}'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
    await sleep(250)
  }
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
  await sleep(350)
  await sleep(300)
  await shot('94-caurums-sanā.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'side hole applied', 25000)
  await sleep(1300)
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'side hole reopen')
  await sleep(700)
  const sideReopen = await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-hole-row').length,
    text: document.querySelector('.solid-hole-row')?.innerText ?? '',
  }))()`)
  record('Sānu caurums saglabājas un atveras rediģēšanai', sideReopen.rows === 1 && /Priekša|Front|\b1\b/.test(sideReopen.text), sideReopen)
  const sideRelief = await client.evaluate("Number(document.querySelector('.solid-feature-layer')?.getAttribute('data-hole-relief') ?? 0)")
  record('Sānu caurumam strādā konusiegremdējums', sideRelief === 1, { sideRelief })
  await shot('121-sanu-konusiegremdejums.png')
  await click('.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
  await sleep(400)

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 7000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (child) await exitChild(child, 2500)
  killApp(port)
  process.exit(1)
}


