import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const shot = async (client, file) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(600)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const click = (client, selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const clickTab = (client, tab) => click(client, `[data-tab="${tab}"]`)
const clickCommand = (client, key) => click(client, `[data-command="${key}"]`)

const fit = async (client) => {
  await clickTab(client, 'tools')
  await sleep(220)
  await clickCommand(client, 'fitView')
  await sleep(1600)
}

const resetScene = async (client) => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists(client, '.start-screen'), 'start screen', 15000)
  await sleep(500)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
  await sleep(700)
}

const createBox = async (client) => {
  await clickTab(client, 'solid')
  await sleep(250)
  await clickCommand(client, 'primitiveBox')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'box builder')
  await sleep(350)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box created')
  await sleep(1200)
  await fit(client)
}

/** Create a box with explicit width/height/depth from the builder fields. */
const createBoxWith = async (client, width, height, depth) => {
  await clickTab(client, 'solid')
  await sleep(250)
  await clickCommand(client, 'primitiveBox')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'box builder')
  await sleep(350)
  for (const [index, value] of [width, height, depth].entries()) {
    await client.evaluate(`(() => {
      const input=[...document.querySelectorAll('.part-builder-modal .pb-field input')][${index}]
      if(!input) return false
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, ${JSON.stringify(String(value))})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      input.blur()
      return true
    })()`)
    // The builder commits on blur; give React a moment before the next field.
    await sleep(450)
  }
  await sleep(400)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box created')
  await sleep(1200)
  await fit(client)
}

const cancelFeature = async (client) => {
  await click(client, '.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
  await sleep(500)
}

const createThreadPart = async (client, kind) => {
  await clickTab(client, 'solid')
  await sleep(250)
  await clickCommand(client, 'thread')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'thread builder')
  await sleep(300)
  await click(client, `.pb-nav [data-kind="${kind}"]`)
  await sleep(250)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'thread part')
  await sleep(1500)
  await fit(client)
}

const insertPreset = async (client, preset) => {
  await clickTab(client, 'insert')
  await sleep(220)
  await clickCommand(client, 'library')
  await waitFor(async () => await exists(client, '.library-modal'), 'library')
  await sleep(300)
  const ok = await click(client, `.library-preset[data-preset="${preset}"] button`)
  await waitFor(async () => !(await exists(client, '.library-modal')), 'preset inserted')
  await sleep(1500)
  await fit(client)
  return ok
}

const deleteSelected = async (client) => {
  await client.evaluate("(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length-1]?.click(); return rows.length })()")
  await sleep(250)
  await clickTab(client, 'mesh')
  await sleep(220)
  await clickCommand(client, 'deleteMesh')
  await sleep(650)
}

const setProperty = (client, name, value) => client.evaluate(`(() => {
  const input = document.querySelector('[data-property="${name}"] input')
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

/** Set a solid-feature dialog field by its data-field key. */
const setFeatureField = (client, field, value) => client.evaluate(`(() => {
  const input = document.querySelector('[data-field="${field}"]')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.blur()
  return true
})()`)

const drawSketch = async (client, points) => {
  await client.evaluate("document.querySelector('[data-command=\"rect\"]')?.click()")
  await waitFor(async () => await exists(client, '.sketch-canvas'), 'sketch pad')
  await sleep(500)
  for (const [fx, fy] of points) {
    const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
    if (!rect) return false
    const x = rect.x + rect.w * fx
    const y = rect.y + rect.h * fy
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(260)
  }
  return true
}

/** Create a solid from the open sketch (0 extrude, 1 revolve, 2 sweep, 3 loft). */
const createSketchSolid = async (client, index) => {
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists(client, '.sketch-solid-panel'), 'solid panel')
  await sleep(300)
  await client.evaluate(`(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[${index}]?.click(); return buttons.length })()`)
  await sleep(350)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists(client, '.sketch-canvas')), 'solid created', 20000)
  await sleep(1200)
  await fit(client)
}

const runLanguage = async (language, index) => {
  const port = 9540 + index
  let client
  let child
  try {
    const one = await launch(port, `workflow-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const select=document.querySelector('.start-nav-language select')
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(650)

    // A plain box, then the five solid-feature dialogs on that same body.
    await resetScene(client)
    await createBox(client)
    await clickTab(client, 'solid')
    await sleep(250)
    await shot(client, `loc-${language}-box.png`)

    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole')
    await sleep(500)
    await shot(client, `loc-${language}-hole-plain.png`)
    await cancelFeature(client)

    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole threaded')
    await sleep(350)
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(650)
    await shot(client, `loc-${language}-hole-threaded.png`)
    await cancelFeature(client)

    for (const [key, file] of [['fillet', 'fillet'], ['chamfer', 'chamfer'], ['shell', 'shell'], ['draft', 'draft']]) {
      await clickCommand(client, key)
      await waitFor(async () => await exists(client, '.solid-feature-layer'), key)
      await sleep(550)
      await shot(client, `loc-${language}-${file}.png`)
      await cancelFeature(client)
    }

    // The hollow result of the shell command, not just its dialog.
    await clickCommand(client, 'shell')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'shell dialog')
    await sleep(450)
    await click(client, '.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'shell applied', 12000)
    await sleep(1200)
    await fit(client)
    await shot(client, `loc-${language}-box-shell.png`)

    await clickCommand(client, 'mirrorSolid')
    await sleep(400)
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.pattern-count-chips button')].find((x)=>x.innerText.trim()==='2'); b?.click(); return true })()")
    await sleep(900)
    await fit(client)
    await shot(client, `loc-${language}-mirror.png`)

    await resetScene(client)
    await createBox(client)
    await clickTab(client, 'solid')
    await sleep(250)
    await clickCommand(client, 'splitBody')
    await sleep(1200)
    await fit(client)
    await shot(client, `loc-${language}-split.png`)

    // Thread families as finished parts.
    await resetScene(client)
    await createThreadPart(client, 'bolt')
    await shot(client, `loc-${language}-bolt.png`)
    await deleteSelected(client)
    await createThreadPart(client, 'nut')
    await shot(client, `loc-${language}-nut.png`)
    await deleteSelected(client)
    await createThreadPart(client, 'threadedRod')
    await shot(client, `loc-${language}-rod.png`)
    await deleteSelected(client)
    await createThreadPart(client, 'threadedCylinder')
    await shot(client, `loc-${language}-thread-cylinder.png`)

    // Bolt + nut assembly by moving the nut onto the shaft.
    await resetScene(client)
    await createThreadPart(client, 'bolt')
    await createThreadPart(client, 'nut')
    await setProperty(client, 'position-y', 20)
    await sleep(500)
    await fit(client)
    await shot(client, `loc-${language}-assembly-bolt-nut.png`)

    // Box + two screws.
    await resetScene(client)
    await createBox(client)
    await createThreadPart(client, 'bolt')
    await setProperty(client, 'position-x', -20)
    await setProperty(client, 'position-y', 20)
    await setProperty(client, 'position-z', -15)
    await sleep(350)
    await createThreadPart(client, 'bolt')
    await setProperty(client, 'position-x', 20)
    await setProperty(client, 'position-y', 20)
    await setProperty(client, 'position-z', 15)
    await sleep(350)
    await fit(client)
    await shot(client, `loc-${language}-assembly-box-screws.png`)

    // Gear families from the library.
    await resetScene(client)
    for (const [preset, file] of [
      ['gear-spur', 'gear-spur'], ['gear-helical', 'gear-helical'],
      ['gear-bevel', 'gear-bevel'], ['gear-planetary', 'gear-planetary'],
    ]) {
      await insertPreset(client, preset)
      await shot(client, `loc-${language}-${file}.png`)
      await deleteSelected(client)
    }

    // Pulley families.
    await resetScene(client)
    for (const [preset, file] of [
      ['pulley-timing40', 'pulley-timing'], ['pulley-v3', 'pulley-v'], ['pulley-v5', 'pulley-multi'],
    ]) {
      await insertPreset(client, preset)
      await shot(client, `loc-${language}-${file}.png`)
      await deleteSelected(client)
    }

    // Two holes in different places: one plain near a corner, one threaded opposite.
    await resetScene(client)
    await createBox(client)
    await clickTab(client, 'solid')
    await sleep(250)
    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole dialog')
    await sleep(400)
    await setFeatureField(client, 'offsetX', -24)
    await setFeatureField(client, 'offsetZ', 18)
    await sleep(300)
    await click(client, '.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'hole applied', 12000)
    await sleep(800)
    await clickTab(client, 'solid')
    await sleep(250)
    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'second hole dialog')
    await sleep(400)
    await setFeatureField(client, 'offsetX', 24)
    await setFeatureField(client, 'offsetZ', -18)
    await sleep(250)
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(450)
    await click(client, '.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'threaded hole applied', 12000)
    await sleep(1200)
    await fit(client)
    await shot(client, `loc-${language}-hole-applied.png`)

    // A curved body: revolve an offset profile around the Y axis.
    await resetScene(client)
    await drawSketch(client, [[0.56, 0.34], [0.72, 0.62]])
    await createSketchSolid(client, 1)
    await shot(client, `loc-${language}-curved-body.png`)

    // Box with a lid and two screws.
    await resetScene(client)
    await createBox(client)
    await createBoxWith(client, 84, 3, 64)
    await setProperty(client, 'position-y', 12)
    await sleep(400)
    await createThreadPart(client, 'bolt')
    await setProperty(client, 'position-x', -26)
    await setProperty(client, 'position-y', 12)
    await setProperty(client, 'position-z', -20)
    await sleep(300)
    await createThreadPart(client, 'bolt')
    await setProperty(client, 'position-x', 26)
    await setProperty(client, 'position-y', 12)
    await setProperty(client, 'position-z', 20)
    await sleep(400)
    await fit(client)
    await shot(client, `loc-${language}-box-lid.png`)

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 8000)
    if (exitCode === 'timeout') killApp(port)
    log('done', language)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
  }
}

for (let index = 0; index < list.length; index += 1) await runLanguage(list[index], index)
process.exit(0)
