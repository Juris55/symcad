/**
 * Captures the manual's new feature screenshots per language:
 *   - a plate with four threaded holes,
 *   - four countersunk holes for screw heads,
 *   - a chamfered hole rim,
 *   - all corners rounded / chamfered in a sketch,
 *   - a circular pattern of eight holes around a bolt circle.
 *
 *   node scripts/e2e/localized-manual-features-shots.mjs [lv ru ...]
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const all = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const requested = process.argv.slice(2).filter((value) => all.includes(value))
const languages = requested.length ? requested : all

const shot = async (client, file) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(700)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (client, selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const clickCommand = (client, key) => click(client, `[data-command="${key}"]`)
const fit = async (client) => {
  await click(client, '[data-tab="tools"]')
  await sleep(320)
  await clickCommand(client, 'fitView')
  await sleep(1700)
}
const setValue = (client, selector, value, enter = true) => client.evaluate(`(() => {
  const input=document.querySelector(${JSON.stringify(selector)})
  if(!input) return false
  input.focus()
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  ${enter ? "input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))" : ''}
  input.blur(); return true
})()`)
const clickCanvas = async (client, fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el=document.querySelector('.sketch-canvas svg'); if(!el) return null
    const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(260)
  return true
}
const reset = async (client, language) => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists(client, '.start-screen'), 'start', 15000)
  await sleep(500)
  await client.evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    if(!select) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change',{bubbles:true}))
    return true
  })()`)
  await sleep(600)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
  await sleep(650)
}
const createPlate = async (client) => {
  await click(client, '[data-tab="solid"]')
  await sleep(300)
  await clickCommand(client, 'primitiveBox')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'plate builder')
  await sleep(400)
  for (const [index, value] of [120, 10, 80].entries()) {
    await client.evaluate(`(() => {
      const input=[...document.querySelectorAll('.part-builder-modal .pb-field input')][${index}]
      if(!input) return false
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, ${JSON.stringify(String(value))})
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
      input.blur(); return true
    })()`)
    await sleep(450)
  }
  await sleep(350)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'plate created', 15000)
  await sleep(1300)
}
const addHole = async (client, { x, z, threaded = false, countersink = false, size = 8 }) => {
  await click(client, '[data-tab="solid"]')
  await sleep(300)
  await clickCommand(client, 'hole')
  await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole dialog')
  await sleep(450)
  if (countersink) {
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.solid-feature-segment button')]; buttons.find((b)=>/countersink/i.test(b.getAttribute('title')||''))?.click(); return buttons.length })()")
    // The segment button may have no title; use the third chip of the hole-type row.
    await client.evaluate("(() => { const rows=[...document.querySelectorAll('.solid-feature-choice')]; const row=rows.find((r)=>r.querySelectorAll('.solid-feature-segment button').length===3); row?.querySelectorAll('.solid-feature-segment button')[2]?.click(); return Boolean(row) })()")
    await sleep(350)
  }
  if (threaded) {
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(400)
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.solid-thread-quick button')]; buttons.find((b)=>(b.innerText||'').trim()==='M8')?.click(); return buttons.length })()")
    await sleep(350)
  }
  await setValue(client, '[data-field="offsetX"]', x)
  await setValue(client, '[data-field="offsetZ"]', z)
  await setValue(client, '[data-field="size"]', size)
  await sleep(350)
  await click(client, '.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'hole applied', 15000)
  await sleep(700)
}
const drawFourCircles = async (client) => {
  await click(client, '[data-tab="design"]')
  await sleep(300)
  await clickCommand(client, 'circle')
  await waitFor(async () => await exists(client, '.sketch-canvas'), 'sketch pad')
  await sleep(550)
  for (const [fx, fy] of [[0.37, 0.32], [0.63, 0.32], [0.37, 0.68], [0.63, 0.68]]) {
    await clickCommand(client, 'circle')
    await sleep(250)
    await clickCanvas(client, fx, fy)
    await clickCanvas(client, fx + 0.012, fy)
    await sleep(250)
  }
}
const addSketchHoles = async (client, { threaded = false, countersink = false } = {}) => {
  await click(client, '[data-tab="solid"]')
  await sleep(350)
  await clickCommand(client, 'hole')
  await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole dialog')
  await sleep(550)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-feature-hole-positions .sf-btn')].find((el)=>el.innerText.includes('+')); b?.click(); return Boolean(b) })()")
  await sleep(450)
  if (countersink) {
    await client.evaluate("(() => { const rows=[...document.querySelectorAll('.solid-feature-choice')]; const row=rows.find((r)=>r.querySelectorAll('.solid-feature-segment button').length===3); row?.querySelectorAll('.solid-feature-segment button')[2]?.click(); return Boolean(row) })()")
    await sleep(350)
  }
  if (threaded) {
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(400)
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.solid-thread-quick button')]; buttons.find((b)=>(b.innerText||'').trim()==='M8')?.click(); return buttons.length })()")
    await sleep(350)
  }
  await click(client, '.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'sketch holes applied', 20000)
  await sleep(900)
  await client.evaluate("document.querySelector('.sketch-head-actions .sketch-icon:last-child')?.click()")
  await sleep(700)
}
const drawRect = async (client) => {
  await click(client, '[data-command="rect"]')
  await waitFor(async () => await exists(client, '.sketch-canvas'), 'sketch pad')
  await sleep(500)
  await clickCanvas(client, 0.36, 0.34)
  await clickCanvas(client, 0.64, 0.64)
  await sleep(400)
}
const allCorners = async (client) => {
  await client.evaluate(`(() => {
    const box=[...document.querySelectorAll('.sketch-foot input[type="checkbox"]')].slice(-1)[0]
    if(!box) return false
    if(!box.checked) box.click()
    return true
  })()`)
  await sleep(250)
}
const treatCorners = async (client, command) => {
  await clickCommand(client, command)
  await sleep(350)
  await setValue(client, '.sketch-foot .sketch-inline-field input[type="number"]', 6, false)
  await sleep(300)
  await allCorners(client)
  await clickCanvas(client, 0.36, 0.5)
  await sleep(600)
}

for (let index = 0; index < languages.length; index += 1) {
  const language = languages[index]
  const port = 9760 + index
  let client
  let child
  try {
    const one = await launch(port, `manual-features-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)

    // Four threaded holes in a plate, drilled from four sketched circles.
    await reset(client, language)
    await createPlate(client)
    await drawFourCircles(client)
    await addSketchHoles(client, { threaded: true })
    await fit(client)
    await shot(client, `loc-${language}-hole-threaded4.png`)

    // Four countersunk holes for screw heads.
    await reset(client, language)
    await createPlate(client)
    await drawFourCircles(client)
    await addSketchHoles(client, { countersink: true })
    await fit(client)
    await shot(client, `loc-${language}-hole-countersink.png`)

    // A chamfered hole rim.
    await reset(client, language)
    await createPlate(client)
    await addHole(client, { x: 0, z: 0, size: 12 })
    await click(client, '[data-tab="solid"]')
    await sleep(300)
    await clickCommand(client, 'chamfer')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'chamfer dialog')
    await sleep(400)
    await client.evaluate("(() => { const box=document.querySelector('.solid-feature-check input'); if(box && !box.checked) box.click(); return Boolean(box) })()")
    await sleep(350)
    await setValue(client, '[data-field="size"]', 1.5)
    await sleep(300)
    await click(client, '.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'rim chamfered', 15000)
    await sleep(1000)
    await fit(client)
    await shot(client, `loc-${language}-hole-rim.png`)

    // All four corners rounded in a sketch.
    await reset(client, language)
    await drawRect(client)
    await treatCorners(client, 'filletAll')
    await shot(client, `loc-${language}-sketch-corners.png`)

    // All four corners chamfered.
    await reset(client, language)
    await drawRect(client)
    await treatCorners(client, 'chamferSketch')
    await shot(client, `loc-${language}-sketch-chamfer.png`)

    // Eight holes around a bolt circle.
    await reset(client, language)
    await click(client, '[data-command="circle"]')
    await waitFor(async () => await exists(client, '.sketch-canvas'), 'sketch pattern')
    await sleep(500)
    await clickCanvas(client, 0.5, 0.5)
    await clickCanvas(client, 0.62, 0.5)
    await click(client, '[data-command="circleCenter"]')
    await sleep(300)
    await clickCanvas(client, 0.5, 0.36)
    await clickCanvas(client, 0.515, 0.36)
    await sleep(400)
    await clickCommand(client, 'patternSketch')
    await sleep(350)
    await setValue(client, '.sketch-foot .sketch-inline-field input[type="number"]', 8, false)
    await sleep(300)
    await clickCanvas(client, 0.5, 0.5)
    await sleep(800)
    await shot(client, `loc-${language}-sketch-pattern.png`)

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(port)
    log('done', language)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
  }
}
process.exit(0)
