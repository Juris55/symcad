import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/**
 * Opens all 202 catalogue models in the real app and checks what the shop sees:
 *   - the piece builds and shows its parts;
 *   - no sliding guide, fixator or roller is drawn on a front;
 *   - a sliding piece shows vertical pulls only, no hinge cups and the note;
 *   - a drawer pull is horizontal.
 * The detail of every pull is covered by the unit grid; this is the browser
 * proof that the catalogue, the dialog and the 3D look agree on all 202 rows.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13650 + (process.pid % 150))
const dir = join(outDir, 'catalog-sweep')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const main = async () => {
  const { child, client } = await launch(port, 'catalog-sweep')
  const results = []
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate(`(() => {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: 'lv' }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      localStorage.setItem('symcad-language', 'lv')
      setTimeout(() => location.reload(), 50)
      return true
    })()`)
    await sleep(2600)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 40000)
    await sleep(700)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog')
    await sleep(500)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(600)
    // One switch for the whole sweep: the dimension panel then reports every
    // model's pulls without reopening it 202 times.
    await client.evaluate(`(() => {
      const button = document.querySelector('[data-preview-dimensions]')
      if (button && button.getAttribute('data-preview-dimensions-active') !== 'true') button.click()
      return true
    })()`)
    await sleep(500)

    const sections = await client.evaluate(`(() => {
      const select = document.querySelector('[data-catalog-section]')
      const found = select ? [...select.options].map((option) => option.value) : []
      for (const known of ['kitchen', 'living', 'bedroom', 'wardrobes', 'hallway', 'bathroom', 'office', 'dining', 'kids', 'other']) {
        if (!found.includes(known)) found.push(known)
      }
      return found
    })()`)

    const setSection = async (section) => {
      await client.evaluate(`(() => {
        const select = document.querySelector('[data-catalog-section]')
        if (!select) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, ${JSON.stringify(section)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(250)
    }

    for (const section of sections) {
      await setSection(section)
      const ids = await client.evaluate(`[...document.querySelectorAll('[data-catalog-select]')]
        .map((row) => row.getAttribute('data-catalog-select'))`)
      for (const id of ids) {
        try {
          const opened = await client.evaluate(`(() => {
            const button = document.querySelector('[data-catalog-open-row="${id}"]')
            if (!button) return false
            button.click()
            return true
          })()`)
          await sleep(320)
          // The dimension panel is a per-piece switch that resets with the piece,
          // so it is turned on for every model before its pulls are read.
          await client.evaluate(`(() => {
            const button = document.querySelector('[data-preview-dimensions]')
            if (button && button.getAttribute('data-preview-dimensions-active') !== 'true') button.click()
            return true
          })()`)
          await sleep(160)
          const look = await client.evaluate(`(() => {
            const handles = document.querySelector('[data-dimension-section="handles"]')
            const hinges = document.querySelector('[data-dimension-section="hinges"]')
            const chips = [...document.querySelectorAll('[data-furniture-inspect] [data-preview-part]')]
              .map((chip) => chip.textContent || '')
            const first = handles?.querySelector('[data-handle-orientation]')
            return {
              parts: chips.length,
              handles: Number(handles?.getAttribute('data-handle-count') ?? -1),
              drawers: Number(handles?.getAttribute('data-handle-drawers') ?? -1),
              vertical: Number(handles?.getAttribute('data-handle-vertical') ?? -1),
              orientation: first?.getAttribute('data-handle-orientation') || '',
              isDrawer: first?.getAttribute('data-handle-drawer') || '',
              hinges: (hinges?.innerText || '').match(/\\((\\d+)\\)/)?.[1] ?? '',
              sliding: Boolean(document.querySelector('[data-sliding-handle-note]')),
              rails: chips.filter((text) => /Bīdāmo durvju (vadotne|augšējais|apakšējais)/.test(text)).length,
              error: Boolean(document.querySelector('[data-error], .error-banner')),
            }
          })()`)
          results.push({ section, id, opened, ...look })
        } catch (error) {
          // Keep the sweep going and name the model that broke instead of
          // losing the whole run to one silent renderer failure.
          results.push({ section, id, opened: false, failed: String(error?.message ?? error) })
          log('model failed', `${section}/${id}: ${error?.message ?? error}`)
        }
      }
      log('section', `${section} ${ids.length} models`)
    }
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }

  const problems = []
  for (const row of results) {
    const tag = `${row.section}/${row.id}`
    if (!row.opened) problems.push(`${tag}: row did not open`)
    if (row.parts < 1) problems.push(`${tag}: no parts drawn`)
    if (row.rails > 0) problems.push(`${tag}: ${row.rails} sliding rail chips`)
    if (row.error) problems.push(`${tag}: error banner`)
    if (row.sliding) {
      if (row.vertical !== row.handles) problems.push(`${tag}: ${row.vertical}/${row.handles} vertical pulls`)
      if (row.hinges !== '0') problems.push(`${tag}: ${row.hinges} hinge cups on sliding leaves`)
    }
    if (row.drawers > 0 && row.orientation === 'vertical' && row.isDrawer === 'true') {
      problems.push(`${tag}: first drawer pull is vertical`)
    }
  }
  const report = { checked: results.length, problems, results }
  writeFileSync(join(dir, 'report.json'), JSON.stringify(report, null, 1))
  log('sweep', `${results.length} models · ${problems.length} problems`)
  for (const problem of problems.slice(0, 40)) log('FAILED', problem)
  if (problems.length) process.exitCode = 1
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
