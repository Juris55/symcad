import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

/**
 * Opens every model in the furniture catalogue and checks the project tab in
 * the real Electron renderer: the 3D look must appear with its parts, the
 * material selector must be present, and the page must not log an error.
 *
 * Each model also gets a screenshot of its 3D look, so the whole range can be
 * reviewed visually after the run.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12300 + (process.pid % 500))
const dir = join(outDir, 'furniture-every')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const LIMIT = Number(process.env.SYMCAD_EVERY_LIMIT ?? 0)

const main = async () => {
  const { child, client } = await launch(port, 'furniture-every')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(600)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)

    await client.evaluate(`(() => {
      window.__fErrors = []
      const push = (value) => {
        const text = String(value).replace(/\\s+/g, ' ').slice(0, 400)
        window.__fErrors.push(text)
        if (window.__fErrors.length > 400) window.__fErrors.shift()
      }
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
      window.__fOpen = (id) => {
        const row = document.querySelector('[data-catalog-open-row="' + id + '"]')
        if (!row) return 'missing'
        row.click()
        return 'ok'
      }
      window.__fSections = () => [...document.querySelectorAll('[data-catalog-section] option')].map((option) => option.value)
      window.__fRows = () => [...document.querySelectorAll('[data-catalog-open-row]')].map((button) => button.getAttribute('data-catalog-open-row'))
      window.__fSelectSection = (section) => {
        const select = document.querySelector('[data-catalog-section]')
        if (!select) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, section)
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
      return true
    })()`)

    const sections = await client.evaluate('window.__fSections()')
    log('sections', sections.join(','))
    const results = []
    for (const section of sections) {
      const selected = await client.evaluate(`window.__fSelectSection(${JSON.stringify(section)})`)
      if (!selected) throw new Error('section selector missing')
      await sleep(450)
      let ids = await client.evaluate('window.__fRows()')
      if (LIMIT > 0) ids = ids.slice(0, LIMIT)
      for (const id of ids) {
        const opened = await client.evaluate(`window.__fOpen(${JSON.stringify(id)})`)
        if (opened !== 'ok') {
          results.push({ id, section, ok: false, error: 'catalogue row missing' })
          continue
        }
        let parts = 0
        try {
          parts = await waitFor(async () => {
            const count = await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)
            return count > 0 ? count : 0
          }, `inspect ${id}`, 25000)
        } catch (error) {
          results.push({ id, section, ok: false, error: String(error.message) })
          log('FAIL', id, 'no 3D look')
          continue
        }
        await sleep(300)
        const info = await client.evaluate(`(() => {
          const inspect = document.querySelector('[data-furniture-inspect]')
          return {
            canvas: Boolean(inspect && inspect.querySelector('[data-preview-canvas] canvas')),
            parts: inspect ? inspect.querySelectorAll('[data-preview-part]').length : 0,
            errors: window.__fErrors.slice(),
            material: document.querySelector('[data-project-material]')?.value || '',
            doorMaterial: document.querySelector('[data-project-door-material]')?.value || '',
            title: inspect ? (inspect.querySelector('[data-preview-info]')?.textContent || '') : '',
          }
        })()`)
        const ignored = /ResizeObserver|WebGL|THREE\.WebGLRenderer|Electron Security|Download the React DevTools|GPU stall/i
        const errors = info.errors.filter((message) => !ignored.test(message))
        const ok = Boolean(info.canvas) && info.parts >= 3 && errors.length === 0 && Boolean(info.material)
        results.push({ id, section, ok, parts: info.parts, material: info.material, doorMaterial: info.doorMaterial, errors: errors.slice(0, 5) })
        const rect = await client.evaluate(`(() => {
          const el = document.querySelector('[data-furniture-inspect] [data-preview-canvas]')
          if (!el) return null
          el.scrollIntoView({ block: 'center' })
          const box = el.getBoundingClientRect()
          return { x: Math.max(0, Math.round(box.x)), y: Math.max(0, Math.round(box.y)), width: Math.round(box.width), height: Math.round(box.height) }
        })()`)
        await sleep(450)
        if (rect && rect.width > 80 && rect.height > 80) {
          try {
            const shot = await client.send('Page.captureScreenshot', {
              format: 'png', captureBeyondViewport: false,
              clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1.5 },
            })
            writeFileSync(join(dir, `${section}--${id}.png`), Buffer.from(shot.data, 'base64'))
          } catch (error) {
            log('shot failed', id, String(error?.message ?? error))
          }
        }
        if (!ok) log('FAIL', section, id, `parts=${info.parts}`, `material=${info.material}`, errors.slice(0, 2).join(' | '))
      }
      log('section done', section, ids.length)
    }
    writeFileSync(join(dir, 'report.json'), JSON.stringify(results, null, 2))
    const failed = results.filter((entry) => !entry.ok)
    log('done', results.length, 'models ·', failed.length, 'failed')
    if (failed.length) {
      for (const entry of failed.slice(0, 40)) log('FAILED', JSON.stringify(entry))
      process.exitCode = 1
    }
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
