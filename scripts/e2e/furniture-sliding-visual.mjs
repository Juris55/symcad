import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { killApp, launch, log, outDir, waitFor } from './lib.mjs'

/**
 * Every sliding-door model in the catalogue, seen from the front and from both
 * sides, so the leaves, the two grooved tracks, the Häfele fixators/rollers and
 * the vertical recessed pulls can be judged on screen and not only in numbers.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13260 + (process.pid % 200))
const tag = 'furniture-sliding-visual'
const dir = join(outDir, tag)
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const MODELS = [
  { id: 'sliding-door-cabinet', section: 'wardrobes', search: 'Skapis 1200' },
  { id: 'sliding-wardrobe', section: 'wardrobes', search: 'Drēbju skapis 1800' },
  { id: 'sliding-wardrobe-2400', section: 'wardrobes', search: 'Drēbju skapis 2400' },
]

const setValue = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const rectOf = (client, selector) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  el.scrollIntoView({ block: 'center' })
  const box = el.getBoundingClientRect()
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
})()`)

const shot = async (client, selector, file) => {
  const rect = await rectOf(client, selector)
  if (!rect || rect.width < 80) return false
  await sleep(1100)
  const image = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1.4 },
  })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  return true
}

const orbit = async (client, selector, dx, dy) => {
  const rect = await rectOf(client, selector)
  if (!rect) return false
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 })
  for (let index = 1; index <= 12; index += 1) {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: cx + (dx * index) / 12, y: cy + (dy * index) / 12, button: 'left', buttons: 1,
    })
    await sleep(16)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + dx, y: cy + dy, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(800)
  return true
}

const main = async () => {
  const { child, client } = await launch(port, tag)
  const canvas = '[data-furniture-inspect] [data-preview-canvas]'
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(700)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog', 30000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(800)
    await setValue(client, '[data-catalog-section]', 'wardrobes')
    await sleep(500)

    for (const model of MODELS) {
      await setValue(client, '[data-catalog-search]', model.search)
      await sleep(700)
      const opened = await client.evaluate(`(() => {
        const row = document.querySelector('[data-catalog-open-row="' + ${JSON.stringify(model.id)} + '"]')
        if (!row) return false
        row.click()
        return true
      })()`)
      await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, `inspect ${model.id}`, 30000)
      await sleep(1600)
      log('open', model.id, opened)
      await shot(client, canvas, `${model.id}-front.png`)
      await orbit(client, canvas, -170, -20)
      await shot(client, canvas, `${model.id}-left.png`)
      await orbit(client, canvas, 320, 10)
      await shot(client, canvas, `${model.id}-right.png`)
      await orbit(client, canvas, -150, 90)
      await shot(client, canvas, `${model.id}-above.png`)
      const hardware = await client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').split('\\n').filter((line) => /fiksator|rull|vadotn|roktur/i.test(line)))()`)
      log('hardware', model.id, JSON.stringify(hardware))
      await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
      await sleep(400)
    }
  } finally {
    client.close()
    killApp(port)
    child.removeAllListeners()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error(error)
  killApp(port)
  process.exit(1)
})
