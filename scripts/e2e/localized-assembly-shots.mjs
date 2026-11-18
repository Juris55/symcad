/**
 * Regenerates the two workflow screenshots that are hardest to automate —
 * a box with a lid and two screws, and a curved body made by revolving an
 * offset profile — in all eight interface languages.
 *
 *   node scripts/e2e/localized-assembly-shots.mjs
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
  await sleep(300)
  await clickCommand(client, 'fitView')
  await sleep(1800)
}
const setField = (client, selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  input.blur()
  return true
})()`)
const setProperty = (client, name, value) => setField(client, `[data-property="${name}"] input`, value)

const createBox = async (client, dims) => {
  await click(client, '[data-tab="solid"]')
  await sleep(300)
  await clickCommand(client, 'primitiveBox')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'box builder')
  await sleep(400)
  if (dims) {
    for (const [index, value] of dims.entries()) {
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
      await sleep(480)
    }
    await sleep(400)
  }
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box created', 15000)
  await sleep(1300)
}

const createBolt = async (client, x, y, z) => {
  await click(client, '[data-tab="solid"]')
  await sleep(300)
  await clickCommand(client, 'thread')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'thread builder')
  await sleep(350)
  await click(client, '.pb-nav [data-kind="bolt"]')
  await sleep(300)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'bolt created', 15000)
  await sleep(1400)
  await setProperty(client, 'position-x', x)
  await setProperty(client, 'position-y', y)
  await setProperty(client, 'position-z', z)
  await sleep(400)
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
  await sleep(700)
}

const drawSketch = async (client, points) => {
  await click(client, '[data-command="rect"]')
  await waitFor(async () => await exists(client, '.sketch-canvas'), 'sketch pad', 20000)
  await sleep(550)
  for (const [fx, fy] of points) {
    const rect = await client.evaluate(`(() => {
      const el=document.querySelector('.sketch-canvas svg'); if(!el) return null
      const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height }
    })()`)
    if (!rect) return false
    const x = rect.x + rect.w * fx
    const y = rect.y + rect.h * fy
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(280)
  }
  return true
}

const revolveSketch = async (client) => {
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists(client, '.sketch-solid-panel'), 'solid panel', 12000)
  await sleep(350)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[1]?.click(); return buttons.length })()")
  await sleep(400)
  await click(client, '.sketch-solid-create')
  await waitFor(async () => !(await exists(client, '.sketch-canvas')), 'revolved', 25000)
  await sleep(1400)
}

for (let index = 0; index < languages.length; index += 1) {
  const language = languages[index]
  const port = 9720 + index
  let client
  let child
  try {
    const one = await launch(port, `assembly-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)

    // Box with a lid and two screws.
    await reset(client, language)
    await createBox(client)
    await createBox(client, [84, 3, 64])
    await setProperty(client, 'position-y', 12)
    await sleep(500)
    await createBolt(client, -28, 12, 24)
    await createBolt(client, 28, 12, 24)
    await fit(client)
    await shot(client, `loc-${language}-box-lid.png`)

    // Curved body from an offset profile.
    await reset(client, language)
    await drawSketch(client, [[0.56, 0.34], [0.72, 0.62]])
    await revolveSketch(client)
    await fit(client)
    await shot(client, `loc-${language}-curved-body.png`)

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
