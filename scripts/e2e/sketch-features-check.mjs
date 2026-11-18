/**
 * Functional checks for the new sketch and hole helpers:
 * quick metric threads in the hole dialog, all-corner chamfer, and the
 * circular sketch pattern (8 holes around a bolt circle).
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9800
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 240))
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const cmd = (key) => click(`[data-command="${key}"]`)
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
}
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(250)
  return true
}
const start = async () => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists('.start-screen'), 'start', 15000)
  await sleep(500)
  await client.evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    setter.call(select,'lv'); select.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(550)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)
}

try {
  const one = await launch(port, 'sketch-features')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await client.evaluate("(() => { window.__symcadErrs = []; window.addEventListener('error', (event) => window.__symcadErrs.push(String(event.message))); window.addEventListener('unhandledrejection', (event) => window.__symcadErrs.push(String(event.reason))); return true })()")
  await sleep(650)

  // 1. Quick metric threads in the hole dialog.
  await start()
  await click('[data-tab="solid"]')
  await sleep(300)
  await cmd('primitiveBox')
  await waitFor(async () => await exists('.part-builder-modal'), 'box builder')
  await sleep(350)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created')
  await sleep(1100)
  await click('[data-tab="solid"]')
  await sleep(250)
  await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole dialog')
  await sleep(400)
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[2]?.click(); return true })()")
  await sleep(300)
  await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
  await sleep(400)
  const chips = await client.evaluate("(() => [...document.querySelectorAll('.solid-thread-quick button')].map((b)=>b.innerText.trim()))()")
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M6'); b?.click(); return Boolean(b) })()")
  await sleep(400)
  const pitch = await client.evaluate("document.querySelector('[data-field=\"pitch\"]')?.value")
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(350)
  const size = await client.evaluate("document.querySelector('[data-field=\"size\"]')?.value")
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[2]?.click(); return true })()")
  await sleep(350)
  const thread = { size, pitch }
  record('Ātrās vītnes presets M3–M16', chips.length >= 9 && chips.includes('M6'), chips)
  record('M6 aizpilda diametru un soli', Number(thread.size) === 6 && Number(thread.pitch) === 1, thread)
  await shot('83-atra-vitne.png')

  // 2. Chamfer all four corners of a rectangle in one click.
  await start()
  await cmd('rectCenter')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(500)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.64, 0.62)
  await sleep(350)
  await cmd('chamferSketch')
  await sleep(350)
  await client.evaluate("(() => { const box=[...document.querySelectorAll('.sketch-foot input[type=\"checkbox\"]')].slice(-1)[0]; if(box && !box.checked) box.click(); return Boolean(box) })()")
  await sleep(300)
  await canvasClick(0.36, 0.5)
  await sleep(600)
  const points = await client.evaluate("(() => (document.querySelector('.sketch-canvas svg polyline')?.getAttribute('points')||'').trim().split(/\\s+/).length)()")
  record('Visi 4 stūri nošķelti vienā klikšķī', points === 9, { points })
  await shot('84-skices-skautne-visi-sturi.png')

  // 3. Circular pattern: eight holes around a bolt circle.
  await start()
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'pattern sketch')
  await sleep(500)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.62, 0.5)
  await cmd('circleCenter')
  await sleep(250)
  await canvasClick(0.5, 0.36)
  await canvasClick(0.515, 0.36)
  await sleep(350)
  await cmd('patternSketch')
  await sleep(300)
  await client.evaluate(`(() => {
    const input=document.querySelector('.sketch-foot .sketch-inline-field input[type="number"]')
    if(!input) return false
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'8'); input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(350)
  await canvasClick(0.5, 0.5)
  await sleep(800)
  const circles = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  const footer = await client.evaluate("(() => document.querySelector('.sketch-foot')?.innerText ?? '')()")
  record('Apļveida raksts uzreiz izveido 8 apļus', circles === 9, { circles, footer: footer.slice(0, 80) })
  await shot('85-skices-aplveida-raksts.png')

  // 3a. If the large circle was selected by mistake, the first click on its
  // centre clears that selection, so the next two clicks still build the ring.
  await start()
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'pattern recovery sketch')
  await sleep(500)
  await canvasClick(0.5, 0.5)
  await canvasClick(0.62, 0.5)
  await cmd('circleCenter')
  await sleep(250)
  await canvasClick(0.5, 0.36)
  await canvasClick(0.515, 0.36)
  await sleep(350)
  await cmd('selectSketch')
  await sleep(300)
  await canvasClick(0.62, 0.5)
  await sleep(300)
  await cmd('patternSketch')
  await sleep(300)
  await client.evaluate(`(() => {
    const input=document.querySelector('.sketch-foot .sketch-inline-field input[type="number"]')
    if(!input) return false
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'8'); input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(300)
  await canvasClick(0.5, 0.5)
  await sleep(500)
  const afterGuard = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  await canvasClick(0.5, 0.36)
  await sleep(350)
  await canvasClick(0.5, 0.5)
  await sleep(900)
  const recovered = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  record('Apļveida raksts atkopjas, ja vispirms bija atlasīts lielais aplis', afterGuard === 2 && recovered === 9, { afterGuard, recovered })

  // 3b. Mirror with count 8 and one small circle makes the whole ring around
  // the large circle, instead of only one reflected copy.
  await start()
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'mirror ring sketch')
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
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'8'); input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(300)
  await canvasClick(0.5, 0.34)
  await sleep(300)
  await canvasClick(0.5, 0.5)
  await sleep(300)
  await canvasClick(0.62, 0.5)
  await sleep(900)
  const mirrorRing = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>6).length)()")
  record('Spoguļošana ar skaitu 8 izveido 8 apļus lielajā aplī', mirrorRing === 9, { mirrorRing })

  // Mirroring all circles must not add a second outer profile or stray holes
  // outside the flange - those became separate cylinders after extrusion.
  await client.evaluate(`(() => {
    const input=[...document.querySelectorAll('.sketch-foot .sketch-inline-field input[type="number"]')][0]
    if(!input) return false
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'0'); input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true
  })()`)
  await sleep(300)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.sketch-foot button')].find((el)=>/Visi apļi|All circles/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()")
  await sleep(400)
  await canvasClick(0.5, 0.5)
  await sleep(300)
  await canvasClick(0.62, 0.5)
  await sleep(900)
  const outsideCircles = await client.evaluate(`(() => {
    const circles=[...document.querySelectorAll('.sketch-canvas svg circle')]
      .map((el)=>({ cx:Number(el.getAttribute('cx')), cy:Number(el.getAttribute('cy')), r:Number(el.getAttribute('r')) }))
      .filter((circle)=>circle.r>6)
    const big=circles.slice().sort((a,b)=>b.r-a.r)[0]
    if(!big) return -1
    return circles.filter((circle)=>circle!==big && Math.hypot(circle.cx-big.cx,circle.cy-big.cy)+circle.r>big.r+0.5).length
  })()`)
  record('Spoguļošana neveido apļus ārpus lielā apļa', outsideCircles === 0, { outsideCircles })

  // 3b. Mirror carries a hole count, so a bolt circle can be mirrored as a group.
  await cmd('mirrorSketch')
  await sleep(400)
  const mirrorField = await client.evaluate(`(() => {
    const label=[...document.querySelectorAll('.sketch-foot .sketch-inline-field')].find((el)=>/Spoguļ|Mirror/i.test(el.innerText||''))
    const input=label?.querySelector('input[type="number"]')
    if(!input) return false
    input.focus()
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input,'8')
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    return true
  })()`)
  record('Spoguļošanai var izvēlēties caurumu skaitu', mirrorField, { mirrorField })

  // 4. Right-click command menu: many actions, and it never blocks sketch panning.
  const rightClick = async (fx, fy) => {
    const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg, .viewport'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
    if (!rect) return false
    const x = rect.x + rect.w * fx
    const y = rect.y + rect.h * fy
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 })
    await sleep(400)
    return true
  }
  await rightClick(0.3, 0.3)
  const inSketch = await exists('.context-menu')
  record('Labā poga skicē netraucē pārvietošanu', !inSketch, { menu: inSketch })
  await client.evaluate("document.querySelector('.sketch-head-actions .sketch-icon:last-child')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'sketch closed', 6000)
  await sleep(400)
  const menuOpened = await rightClick(0.5, 0.9)
  const menu = await client.evaluate(`(() => {
    const el=document.querySelector('.context-menu')
    const rect=el?.getBoundingClientRect()
    return {
      open: Boolean(el),
      sections: document.querySelectorAll('.context-menu .context-section').length,
      buttons: [...document.querySelectorAll('.context-menu button')].map((b)=>b.innerText.trim()),
      top: rect?.top ?? -1,
      bottom: rect?.bottom ?? -1,
      viewport: window.innerHeight,
    }
  })()`)
  record('Labā poga atver pilnu komandu izvēlni', menuOpened && menu.open && menu.sections >= 5 && menu.buttons.length >= 20, { sections: menu.sections, buttons: menu.buttons.length })
  record('Kontekstizvēlne ir pilnībā redzama arī pie loga apakšas', menu.top >= 0 && menu.bottom <= menu.viewport - 2, { top: menu.top, bottom: menu.bottom, viewport: menu.viewport })
  await shot('86-labas-pogas-izvelne.png')
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.context-menu button')].find((el)=>el.innerText.trim()==='Skice'); b?.click(); return Boolean(b) })()")
  try {
    await waitFor(async () => await exists('.sketch-canvas'), 'sketch from context menu', 12000)
  } catch (error) {
    log('ctx state', await client.evaluate("JSON.stringify({ errs: window.__symcadErrs ?? [], canvas: Boolean(document.querySelector('.sketch-canvas')), menu: Boolean(document.querySelector('.context-menu')), tab: [...document.querySelectorAll('.workspace-tab')].find((t) => t.classList.contains('selected'))?.innerText, body: document.body.innerText.slice(0, 200) })"))
    // Second attempt through the ribbon tells apart "openSketch broken" and
    // "the menu click never reached its handler".
    await client.evaluate("(() => { document.querySelector('[data-tab=\"design\"]')?.click(); return true })()")
    await sleep(300)
    await client.evaluate("(() => { document.querySelector('[data-command=\"circle\"]')?.click(); return true })()")
    await sleep(1500)
    log('ribbon retry canvas', await exists('.sketch-canvas'))
    throw error
  }
  record('Kontekstizvēlne atver skici', true)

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
