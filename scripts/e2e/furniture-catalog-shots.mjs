import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

/**
 * Photographs catalogue models in the project tab's 3D look, cropped to the
 * canvas at 3x so panel edges and gaps can be judged. Two angles per model.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12200 + (process.pid % 500))
const dir = join(outDir, 'furniture-shots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const MODELS = (process.env.SYMCAD_SHOT_MODELS ?? [
  'base-cabinet',
  'sink-base-cabinet',
  'wall-cabinet',
  'wardrobe',
  'bed',
  'round-dining-table',
  'dining-table',
  'bookcase',
].join(',')).split(',').map((id) => id.trim()).filter(Boolean)

const SECTIONS = {
  'base-cabinet': 'kitchen', 'sink-base-cabinet': 'kitchen', 'wall-cabinet': 'kitchen',
  'wall-cabinet-glass-doors': 'kitchen', 'wall-cabinet-lift-up-door': 'kitchen',
  wardrobe: 'wardrobes', 'sliding-wardrobe': 'wardrobes', bed: 'bedroom', 'bunk-bed': 'kids',
  'round-dining-table': 'dining', 'dining-table': 'dining', bookcase: 'living',
  'display-cabinet': 'living', 'mirror-cabinet': 'bathroom', crib: 'kids',
}

const main = async () => {
  const { child, client } = await launch(port, 'furniture-shots')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(1200)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(900)

    for (const id of MODELS) {
      const section = SECTIONS[id]
      if (!section) throw new Error('unknown model section: ' + id)
      await client.evaluate(`(() => {
        const select = document.querySelector('[role="dialog"] [data-tab-pane="active"] [data-catalog-section]')
        if (!select) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, ${JSON.stringify(section)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(500)
      const opened = await client.evaluate(`(() => {
        const open = document.querySelector('[data-catalog-open-row="${id}"]')
        if (!open) return false
        open.click()
        return true
      })()`)
      if (!opened) throw new Error('catalog row missing: ' + id)
      await waitFor(async () => await client.evaluate(`!!document.querySelector('[data-furniture-inspect] [data-preview-canvas] canvas')`), `inspect ${id}`, 30000)
      await sleep(1800)
      const rect = await client.evaluate(`(() => {
        const el = document.querySelector('[data-furniture-inspect] [data-preview-canvas]')
        if (!el) return null
        el.scrollIntoView({ block: 'center' })
        const box = el.getBoundingClientRect()
        return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
      })()`)
      await sleep(700)
      const parts = await client.evaluate(`document.querySelectorAll('[data-preview-part]').length`)
      const capture = async (suffix) => {
        const shot = await client.send('Page.captureScreenshot', {
          format: 'png', captureBeyondViewport: false,
          clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 3 },
        })
        writeFileSync(join(dir, `${id}${suffix}.png`), Buffer.from(shot.data, 'base64'))
      }
      await capture('')
      const fronts = await client.evaluate(`[...document.querySelectorAll('[data-preview-part]')].filter((b) => /durv|durti|фасад/i.test(b.textContent || '')).length`)
      if (fronts > 0) {
        await client.evaluate(`(() => {
          const fronts = [...document.querySelectorAll('[data-preview-part]')].filter((b) => /durv|durti|фасад/i.test(b.textContent || ''))
          fronts.forEach((b) => b.click())
          return fronts.length
        })()`)
        await sleep(1400)
        await capture('-open')
        await client.evaluate(`(() => {
          const fronts = [...document.querySelectorAll('[data-preview-part]')].filter((b) => /durv|durti|фасад/i.test(b.textContent || ''))
          fronts.forEach((b) => b.click())
          return fronts.length
        })()`)
        await sleep(1000)
      }
      // A small orbit to the left so the near side and the reveal are readable.
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, button: 'left', buttons: 1, clickCount: 1 })
      for (let step = 1; step <= 8; step += 1) {
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x + rect.width / 2 - step * 9, y: rect.y + rect.height / 2 + step * 2, button: 'left', buttons: 1 })
      }
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x + rect.width / 2 - 72, y: rect.y + rect.height / 2 + 16, button: 'left', buttons: 0, clickCount: 1 })
      await sleep(1300)
      await capture('-angle')
      log('shot', id, `${parts} parts`, `fronts=${fronts}`, `${rect.width}x${rect.height}`)
    }
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
