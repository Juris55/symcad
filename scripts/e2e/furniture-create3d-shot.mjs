import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

/**
 * Presses "Create furniture 3D" for one model of every furniture family and
 * photographs the result in the main viewport.
 *
 * The assembled piece is added as five colour groups. Each mesh must land on
 * the same floor offset — if the viewport grounds every group on its own, the
 * worktop lies on the floor and the piece looks scattered. The dialog stays
 * mounted (hidden while the screenshot is taken), so opening the next model
 * removes the previous one exactly as it does for a user.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13200 + (process.pid % 300))
const dir = join(outDir, 'furniture-create3d')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const MODELS = (process.env.SYMCAD_CREATE_MODELS ?? [
  'kitchen/base-cabinet',
  'kitchen/wall-cabinet',
  'kitchen/tall-pantry-cabinet',
  'kitchen/kitchen-run-white',
  'kitchen/sink-base-cabinet',
  'living/sideboard',
  'living/tv-stand',
  'living/bookcase',
  'living/coffee-table',
  'bedroom/bed',
  'bedroom/chest-of-drawers',
  'bedroom/nightstand',
  'wardrobes/wardrobe',
  'wardrobes/sliding-wardrobe',
  'hallway/hallway-unit',
  'bathroom/bathroom-vanity-unit',
  'office/writing-desk',
  'office/filing-cabinet',
  'dining/dining-table',
  'dining/round-dining-table',
  'kids/bunk-bed',
  'other/workbench',
].join(',')).split(',').map((entry) => entry.trim()).filter(Boolean)

const results = []

const main = async () => {
  const { child, client } = await launch(port, 'furniture-create3d')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`(() => {
      window.__createErrors = []
      const push = (value) => { const text = String(value).replace(/\\s+/g, ' ').slice(0, 300); window.__createErrors.push(text) }
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
      return true
    })()`)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(250)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(400)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(400)

    for (const model of MODELS) {
      const [section, id] = model.split('/')
      await client.evaluate(`(() => {
        const select = document.querySelector('[role="dialog"] [data-catalog-section]')
        if (!select) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, ${JSON.stringify(section)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(450)
      const opened = await client.evaluate(`(() => {
        const row = document.querySelector('[data-catalog-open-row="' + ${JSON.stringify(id)} + '"]')
        if (!row) return false
        row.click()
        return true
      })()`)
      if (!opened) { results.push({ model, ok: false, error: 'catalogue row missing' }); continue }
      await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, `inspect ${id}`, 25000)
      await sleep(500)
      await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
      await sleep(2200)

      // Hide the dialog without unmounting it (so the next model still removes
      // this piece), frame the viewport and photograph the created furniture.
      await client.evaluate(`(() => {
        const dialog = document.querySelector('[role="dialog"]')
        if (dialog) { dialog.dataset.prevVisibility = dialog.style.visibility; dialog.style.visibility = 'hidden' }
        return true
      })()`)
      await sleep(250)
      await client.evaluate(`document.querySelector('[data-command="viewIso"]')?.click()`)
      await sleep(350)
      await client.evaluate(`document.querySelector('[data-command="home"]')?.click()`)
      await sleep(1300)
      const meshPositions = await client.evaluate(`(() => {
        const rows = [...document.querySelectorAll('.tree-mesh[data-mesh-id]')]
        const read = (property) => {
          const input = document.querySelector('[data-property="' + property + '"] input')
          return input ? Number(input.value) : null
        }
        const out = []
        for (const row of rows) {
          row.querySelector('.tree-mesh-name')?.click()
          out.push({ id: row.getAttribute('data-mesh-id'), y: read('position-y') })
        }
        return out
      })()`)
      await sleep(250)
      const errors = (await client.evaluate(`(window.__createErrors || []).slice()`)).filter((message) => !/WebGL|ResizeObserver|GPU stall/i.test(message))
      const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      const file = join(dir, `${section}--${id}.png`)
      writeFileSync(file, Buffer.from(shot.data, 'base64'))

      const ys = meshPositions.map((entry) => entry.y).filter((value) => Number.isFinite(value))
      // Every group of one piece must share the same floor offset; a piece that
      // is all one group has only that single value to check.
      const sameFloor = ys.length > 0 && ys.every((value) => Math.abs(value + 10) < 1)
      results.push({ model, ok: sameFloor && errors.length === 0, meshes: meshPositions.length, ys, errors: errors.slice(0, 3), file })
      log(sameFloor ? 'PASS' : 'FAIL', model, `${meshPositions.length} meshes`, `Yroll=${[...new Set(ys)].join(',')}`, errors.length ? errors[0] : '')

      await client.evaluate(`(() => {
        const dialog = document.querySelector('[role="dialog"]')
        if (dialog) dialog.style.visibility = dialog.dataset.prevVisibility || ''
        return true
      })()`)
      await sleep(250)
    }

    writeFileSync(join(dir, 'report.json'), JSON.stringify(results, null, 2))
    const failed = results.filter((entry) => !entry.ok)
    log('done', results.length, 'models ·', failed.length, 'failed')
    if (failed.length) process.exitCode = 1
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
