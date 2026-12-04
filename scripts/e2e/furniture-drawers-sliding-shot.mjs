import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/**
 * Fresh screenshots of the two things the shop reported wrong:
 *   - every drawer pull on a chest, horizontal and centred on its front;
 *   - a sliding cabinet whose leaves run inside the carcass on grooved guides,
 *     with a vertical recessed pull on each leaf and no rail on the face.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13620 + (process.pid % 200))
const dir = join(outDir, 'drawers-sliding')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(400)
  return ok
}
const setInput = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const setSelect = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const shot = async (client, name) => {
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}
// The dimension panel is opt-in and resets with every new piece.
const showDimensions = async (client) => {
  await client.evaluate(`(() => {
    const button = document.querySelector('[data-preview-dimensions]')
    if (button && button.getAttribute('data-preview-dimensions-active') !== 'true') button.click()
    return true
  })()`)
  await sleep(500)
}

const main = async () => {
  const { child, client } = await launch(port, 'drawers-sliding-shots')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
    await client.evaluate(`(() => {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: 'lv', theme: 'dark' }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      localStorage.setItem('symcad-language', 'lv')
      setTimeout(() => location.reload(), 60)
      return true
    })()`)
    await sleep(3000)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog')
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(800)

    // ── Chest of drawers ────────────────────────────────────────────────────
    await setSelect(client, '[data-catalog-section]', 'bedroom')
    await sleep(500)
    await setInput(client, '[data-catalog-search]', 'Kumode')
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-catalog-list]')?.scrollIntoView({ block: 'start' })`)
    await sleep(700)
    await shot(client, '01-catalog-chest-cards.png')
    await click(client, '[data-catalog-open-row="dresser"]')
    await sleep(2800)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1000)
    await showDimensions(client)
    const chest = await client.evaluate(`(() => {
      const section = document.querySelector('[data-dimension-section="handles"]')
      return {
        count: Number(section?.getAttribute('data-handle-count')),
        drawers: Number(section?.getAttribute('data-handle-drawers')),
        vertical: Number(section?.getAttribute('data-handle-vertical')),
        orientation: document.querySelector('[data-handle-orientation]')?.getAttribute('data-handle-orientation') || '',
      }
    })()`)
    log('chest handles', JSON.stringify(chest))
    await shot(client, '02-chest-drawers-3d.png')

    // ── Sliding cabinet ────────────────────────────────────────────────────
    await setSelect(client, '[data-catalog-section]', 'wardrobes')
    await sleep(500)
    await setInput(client, '[data-catalog-search]', 'bīdāmās')
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-catalog-list]')?.scrollIntoView({ block: 'start' })`)
    await sleep(700)
    await shot(client, '03-catalog-sliding-cards.png')
    await click(client, '[data-catalog-open-row="sliding-door-cabinet"]')
    await sleep(2800)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1000)
    await showDimensions(client)
    const sliding = await client.evaluate(`(() => {
      const handles = document.querySelector('[data-dimension-section="handles"]')
      const hinges = document.querySelector('[data-dimension-section="hinges"]')
      const chips = [...document.querySelectorAll('[data-furniture-inspect] [data-preview-part]')]
        .map((chip) => chip.textContent || '')
      return {
        count: Number(handles?.getAttribute('data-handle-count')),
        vertical: Number(handles?.getAttribute('data-handle-vertical')),
        orientation: document.querySelector('[data-handle-orientation]')?.getAttribute('data-handle-orientation') || '',
        hinges: (hinges?.innerText || '').match(/\\((\\d+)\\)/)?.[1] || '',
        rails: chips.filter((text) => /Bīdāmo durvju (vadotne|augšējais|apakšējais)/.test(text)),
      }
    })()`)
    log('sliding model', JSON.stringify(sliding))
    await shot(client, '04-sliding-cabinet-closed.png')
    // Open the fronts to show the leaves sitting inside the grooved carcass.
    await client.evaluate(`document.querySelector('[data-preview-open]')?.click()`)
    await sleep(1200)
    await shot(client, '05-sliding-cabinet-open.png')
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
