import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const requested = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const langs = requested.length ? requested : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const shot = async (client, file) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()").catch(() => undefined)
  await sleep(650)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}

const click = (client, selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)

const clickCommand = (client, key) => click(client, `[data-command="${key}"]`)
const clickTab = (client, tab) => click(client, `[data-tab="${tab}"]`)

const canvasClick = async (client, fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.sketch-canvas svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(240)
  return true
}

const fit = async (client) => {
  await clickTab(client, 'tools')
  await sleep(250)
  await clickCommand(client, 'fitView')
  await sleep(1700)
}

const selectLastMesh = (client) => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]
  const row = rows[rows.length - 1]
  row?.click()
  return rows.length
})()`)

const insertPreset = async (client, preset) => {
  await clickTab(client, 'insert')
  await sleep(250)
  await clickCommand(client, 'library')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library open')
  await sleep(350)
  const inserted = await client.evaluate(`(() => {
    const card = document.querySelector('.library-preset[data-preset="${preset}"]')
    const button = card?.querySelector('button')
    button?.click()
    return Boolean(button)
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.library-modal')")), `insert ${preset}`)
  await sleep(preset === 'truck' ? 2600 : 1400)
  await fit(client)
  return inserted
}

const deleteSelected = async (client) => {
  await selectLastMesh(client)
  await sleep(250)
  await clickTab(client, 'mesh')
  await sleep(250)
  await clickCommand(client, 'deleteMesh')
  await sleep(650)
}

const runLanguage = async (lang, index) => {
  const port = 9440 + index
  let client
  let child
  try {
    const one = await launch(port, `tour-${lang}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)

    const switched = await client.evaluate(`(() => {
      const sel = document.querySelector('.start-nav-language select')
      if (!sel) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(sel, ${JSON.stringify(lang)})
      sel.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!switched) throw new Error('language select not found')
    await sleep(900)
    await shot(client, `loc-${lang}-start.png`)

    await click(client, '.start-card.primary')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
    await sleep(900)
    await shot(client, `loc-${lang}-workspace.png`)

    // A real 2D sketch with a rectangle and a circular hole.
    await clickTab(client, 'design')
    await sleep(350)
    await clickCommand(client, 'rect')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad')
    await sleep(650)
    await canvasClick(client, 0.3, 0.3)
    await canvasClick(client, 0.7, 0.7)
    await clickCommand(client, 'circle')
    await sleep(300)
    await canvasClick(client, 0.5, 0.5)
    await canvasClick(client, 0.56, 0.5)
    await sleep(500)
    await shot(client, `loc-${lang}-sketch.png`)

    // The sketch-to-solid panel, with the profile still visible behind it.
    await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-action')]; actions[actions.length-1]?.click(); return true })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-solid-panel')"), 'sketch solid panel')
    await sleep(600)
    await shot(client, `loc-${lang}-extrude.png`)
    await client.evaluate("(() => { const icons=[...document.querySelectorAll('.sketch-icon')]; icons[icons.length-1]?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.sketch-canvas')")), 'sketch closed')
    await sleep(700)

    // A box gives the hole and thread dialogs a real body to work on.
    await clickTab(client, 'solid')
    await sleep(300)
    await clickCommand(client, 'primitiveBox')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
    await sleep(400)
    await click(client, '.part-builder-modal .su-accent')
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box created')
    await sleep(1200)
    await fit(client)
    await clickTab(client, 'solid')
    await sleep(300)
    await selectLastMesh(client)
    await sleep(300)

    await clickCommand(client, 'hole')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog')
    await sleep(1400)
    await shot(client, `loc-${lang}-hole.png`)
    await click(client, '.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
    await sleep(500)

    await clickCommand(client, 'thread')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'thread builder')
    await sleep(350)
    await click(client, '.pb-nav [data-kind="bolt"]')
    await sleep(1100)
    await shot(client, `loc-${lang}-thread.png`)
    await click(client, '.part-builder-modal header button')
    await sleep(500)

    // Library cards, then one gear, one pulley and one drawing part.
    await clickTab(client, 'insert')
    await sleep(250)
    await clickCommand(client, 'library')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library open')
    await sleep(500)
    await shot(client, `loc-${lang}-library.png`)
    await click(client, '.library-modal header button')
    await sleep(450)

    await insertPreset(client, 'gear-spur')
    await shot(client, `loc-${lang}-gear.png`)
    await deleteSelected(client)

    await insertPreset(client, 'pulley-timing40')
    await shot(client, `loc-${lang}-pulley.png`)
    await deleteSelected(client)

    await insertPreset(client, 'flywheelHousing')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.feature-tree')"), 'housing tree')
    await sleep(500)
    await shot(client, `loc-${lang}-housing.png`)
    await click(client, '.ft-row .ft-main')
    await sleep(500)
    await shot(client, `loc-${lang}-tree.png`)
    await deleteSelected(client)

    await insertPreset(client, 'truck')
    await shot(client, `loc-${lang}-truck.png`)

    // Settings.
    await click(client, '.avatar-button')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.settings-modal')"), 'settings')
    await sleep(600)
    await shot(client, `loc-${lang}-settings.png`)
    await click(client, '.settings-modal header button')
    await sleep(450)

    // AI assistant.
    await clickCommand(client, 'textToCad')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.ai-modal')"), 'ai dialog')
    await sleep(600)
    await shot(client, `loc-${lang}-ai.png`)
    await click(client, '.ai-modal header button')
    await sleep(450)

    // Shortcuts and the illustrated manual itself.
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.titlebar-right .launch-button')]; buttons[2]?.click(); return buttons.length })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.shortcuts-modal')"), 'shortcuts')
    await sleep(500)
    await shot(client, `loc-${lang}-shortcuts.png`)
    await click(client, '.shortcuts-modal header button')
    await sleep(450)

    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.titlebar-right .launch-button')]; buttons[1]?.click(); return buttons.length })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.tutorial-center')"), 'tutorial')
    await sleep(500)
    await click(client, '[data-topic="sketch"]')
    await sleep(700)
    await client.evaluate("(() => { const page=document.querySelector('.tutorial-page'); if(page) page.scrollTop=0; return true })()")
    await sleep(350)
    await shot(client, `loc-${lang}-tutorial.png`)

    await client.evaluate("(() => { window.close(); return true })()").catch(() => undefined)
    await sleep(500)
    const exitCode = await exitChild(child, 8000)
    if (exitCode === 'timeout') killApp(port)
    log('done', lang)
  } catch (error) {
    log('FAIL', lang, String(error))
    if (client) {
      try { await shot(client, `loc-${lang}-error.png`) } catch { /* ignore */ }
      try { await client.evaluate("(() => { window.close(); return true })()") } catch { /* ignore */ }
    }
    if (child) await exitChild(child, 3000)
    killApp(port)
  }
}

for (let index = 0; index < langs.length; index += 1) {
  await runLanguage(langs[index], index)
}
process.exit(0)
