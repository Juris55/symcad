/**
 * Captures the "many holes" manual chapter per language:
 *   - a plate sketch where one hole was mirrored into four,
 *   - a round flange with eight holes cut from a patterned sketch.
 *
 *   node scripts/e2e/localized-many-holes-shots.mjs [lv ru ...]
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
  await sleep(600)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (client, selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const cmd = (client, key) => click(client, `[data-command="${key}"]`)
const fit = async (client) => {
  await click(client, '[data-tab="tools"]')
  await sleep(300)
  await cmd(client, 'fitView')
  await sleep(1600)
}
const canvasClick = async (client, fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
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
    const sel=document.querySelector('.start-nav-language select')
    const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    setter.call(sel, ${JSON.stringify(language)}); sel.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(550)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
  await sleep(650)
}

for (let index = 0; index < languages.length; index += 1) {
  const language = languages[index]
  const port = 9840 + index
  let client
  let child
  try {
    const one = await launch(port, `many-holes-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)

    // One hole mirrored twice: four holes on a rectangular plate.
    await reset(client, language)
    await cmd(client, 'rect')
    await waitFor(async () => await exists(client, '.sketch-canvas'), 'rect sketch')
    await sleep(500)
    await canvasClick(client, 0.35, 0.35)
    await canvasClick(client, 0.65, 0.65)
    await cmd(client, 'circleCenter')
    await sleep(250)
    await canvasClick(client, 0.42, 0.42)
    await canvasClick(client, 0.432, 0.42)
    await sleep(350)
    await cmd(client, 'mirrorSketch')
    await sleep(300)
    // The new hole is selected; mirror it across the vertical centre line.
    await canvasClick(client, 0.5, 0.3)
    await canvasClick(client, 0.5, 0.7)
    await sleep(650)
    // Both copies stay selected: mirror the pair across the horizontal line.
    await canvasClick(client, 0.3, 0.5)
    await canvasClick(client, 0.7, 0.5)
    await sleep(700)
    const holes = await client.evaluate("(() => [...document.querySelectorAll('.sketch-canvas svg circle')].filter((el)=>Number(el.getAttribute('r'))>4 && Number(el.getAttribute('r'))<20).length)()")
    log('mirrored holes', holes)
    await shot(client, `loc-${language}-many-holes-sketch.png`)

    // Round flange: one hole patterned into eight, then extruded.
    await reset(client, language)
    await cmd(client, 'circle')
    await waitFor(async () => await exists(client, '.sketch-canvas'), 'flange sketch')
    await sleep(500)
    await canvasClick(client, 0.5, 0.5)
    await canvasClick(client, 0.66, 0.5)
    await cmd(client, 'circleCenter')
    await sleep(250)
    await canvasClick(client, 0.5, 0.35)
    await canvasClick(client, 0.513, 0.35)
    await sleep(350)
    await cmd(client, 'patternSketch')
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
    await canvasClick(client, 0.5, 0.5)
    await sleep(900)
    // Extrude the whole sketch (outer circle with eight hole loops).
    await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
    await waitFor(async () => await exists(client, '.sketch-solid-panel'), 'solid panel', 12000)
    await sleep(350)
    await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
    await waitFor(async () => !(await exists(client, '.sketch-canvas')), 'flange created', 25000)
    await sleep(1300)
    await fit(client)
    await shot(client, `loc-${language}-many-holes-part.png`)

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
