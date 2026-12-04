import { launch, waitFor, log, exitChild, killApp } from './lib.mjs'

/**
 * End-to-end check of the multi-unit composition builder.
 *
 * Opens the Manufacturing project tab in Latvian, adds base, upper and top-box
 * sections, switches one section to sliding doors, spans a long and a short
 * worktop, builds the run in 3D and then verifies that the whole run reaches the
 * part editor, the hardware bill (Häfele sliding gear, feet and cabinet
 * hangers), the split-into-parts path and the BOM.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13100 + (process.pid % 300))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return false
    element.click()
    return true
  })()`)
  await sleep(220)
  return ok
}

const count = (client, selector) => client.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
const text = (client, selector) => client.evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText || '')`)

const main = async () => {
  const { child, client } = await launch(port, 'furniture-composition')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
    await sleep(800)

    // The whole run is read in Latvian, so the shop's own labels are checked.
    await client.evaluate(`(() => {
      try {
        const raw = localStorage.getItem('symcad-settings')
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
        parsed.state = { ...(parsed.state || {}), language: 'lv' }
        localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      } catch { /* a broken store is replaced on the next write */ }
      localStorage.setItem('symcad-language', 'lv')
      setTimeout(() => location.reload(), 60)
      return true
    })()`)
    await sleep(3000)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 40000)
    await sleep(700)

    // Watch for renderer errors and unhandled rejections before touching the UI.
    await client.evaluate(`(() => {
      window.__symcadErrors = []
      const record = (value) => { try { window.__symcadErrors.push(String(value).slice(0, 500)) } catch { /* ignore */ } }
      window.addEventListener('error', (event) => record(event.message || event.error))
      window.addEventListener('unhandledrejection', (event) => record(event.reason?.message || event.reason))
      const original = console.error
      console.error = (...args) => { record(args.map((arg) => (arg && arg.message) || arg).join(' ')); original.apply(console, args) }
      return true
    })()`)

    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)

    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(450)
    const opened = await client.evaluate(`(() => {
      const hit = document.querySelector('[data-command="manufacturing"]')
      hit?.click()
      return Boolean(hit)
    })()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(700)
    record('Manufacturing dialog opens from Tools', opened, '')

    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)

    const card = await client.evaluate(`(() => {
      const element = document.querySelector('[data-project-composition]')
      return {
        present: Boolean(element),
        title: element?.innerText?.split('\\n')[0] || '',
        units: element ? element.querySelectorAll('[data-composition-unit]').length : 0,
        addBase: Boolean(element?.querySelector('[data-composition-add-base]')),
        addUpper: Boolean(element?.querySelector('[data-composition-add-upper]')),
        addTop: Boolean(element?.querySelector('[data-composition-add-top]')),
        create: Boolean(element?.querySelector('[data-composition-create]')),
      }
    })()`)
    record('Composition card with its unit buttons', card.present && card.addBase && card.addUpper && card.addTop && card.create && card.units >= 1,
      `${card.units} unit(s) · ${card.title}`)

    // One base unit is already there; add two more base, two upper and one top box.
    const addBase = await click(client, '[data-composition-add-base]')
    await click(client, '[data-composition-add-base]')
    await click(client, '[data-composition-add-upper]')
    await click(client, '[data-composition-add-upper]')
    const addTop = await click(client, '[data-composition-add-top]')
    await sleep(500)
    const units = await client.evaluate(`[...document.querySelectorAll('[data-composition-unit]')].map((row) => ({
      row: row.querySelector('[data-composition-row]')?.value,
      kind: row.querySelector('[data-composition-kind]')?.value,
      doorStyle: row.querySelector('[data-composition-door-style]')?.value,
      width: Number(row.querySelector('[data-composition-width]')?.value || 0),
      height: Number(row.querySelector('[data-composition-height]')?.value || 0),
      depth: Number(row.querySelector('[data-composition-depth]')?.value || 0),
      hasRemove: Boolean(row.querySelector('[data-composition-remove]')),
    }))`)
    const bases = units.filter((unit) => unit.row === 'base')
    const uppers = units.filter((unit) => unit.row === 'upper')
    const tops = units.filter((unit) => unit.row === 'top')
    record('Adds base, upper and top-box sections',
      addBase && addTop && bases.length === 3 && uppers.length === 2 && tops.length === 1
        && units.every((unit) => unit.hasRemove && unit.width > 0 && unit.height > 0 && unit.depth > 0),
      `${bases.length} base · ${uppers.length} upper · ${tops.length} top · ${units.map((unit) => `${unit.width}×${unit.height}×${unit.depth}`).join(', ')}`)
    record('Upper and top-box rows are wall-mounted wall units',
      uppers.every((unit) => unit.height === 600 && unit.depth === 350) && tops.every((unit) => unit.height === 350 && unit.depth === 350),
      `upper ${uppers.map((unit) => `${unit.height}/${unit.depth}`).join(',')} · top ${tops.map((unit) => `${unit.height}/${unit.depth}`).join(',')}`)

    // The first base section runs on sliding doors, so the run must order its gear.
    const sliding = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-composition-unit]')]
      const base = rows.find((row) => row.querySelector('[data-composition-row]')?.value === 'base')
      const select = base?.querySelector('[data-composition-door-style]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'sliding')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return select.value === 'sliding'
    })()`)
    await sleep(300)
    record('A section can be switched to sliding doors', sliding, '')

    const longWorktop = await click(client, '[data-composition-add-long-worktop]')
    await sleep(250)
    const shortWorktop = await click(client, '[data-composition-add-short-worktop]')
    await sleep(400)
    const worktops = await client.evaluate(`[...document.querySelectorAll('[data-composition-worktop]')].map((row) => ({
      material: row.querySelector('[data-composition-worktop-material]')?.value,
      thickness: Number(row.querySelector('[data-composition-worktop-thickness]')?.value || 0),
      overhang: Number(row.querySelector('[data-composition-worktop-overhang]')?.value || 0),
      start: row.querySelector('[data-composition-worktop-start]')?.value,
      end: row.querySelector('[data-composition-worktop-end]')?.value,
      removable: Boolean(row.querySelector('[data-composition-remove-worktop]')),
    }))`)
    const spans = worktops.map((worktop) => (worktop.start === worktop.end ? 'short' : 'long'))
    record('Long and short worktops are added',
      longWorktop && shortWorktop && worktops.length === 2
        && worktops.every((worktop) => worktop.thickness === 38 && worktop.overhang === 20 && worktop.removable)
        && new Set(worktops.map((worktop) => worktop.material)).size === 1 && Boolean(worktops[0].material)
        && spans.includes('long') && spans.includes('short'),
      worktops.map((worktop) => `${worktop.start}→${worktop.end} ${worktop.material} ${worktop.thickness}/${worktop.overhang}`).join(' · '))

    // Build the whole composition into one project; the part editor proves it.
    const created = await click(client, '[data-composition-create]')
    await waitFor(async () => (await count(client, '[data-part-select] option')) >= 2, 'composition project parts', 180000)
    await sleep(900)
    record('Create composition in 3D', created, '')

    const parts = await client.evaluate(`(() => {
      const select = document.querySelector('[data-part-select]')
      if (!select) return { count: 0, unique: 0, codes: [] }
      const codes = [...select.options].map((option) => option.value)
      return { count: codes.length, unique: new Set(codes).size, codes }
    })()`)
    record('Every unit reaches the part editor with a unique code',
      parts.count >= 40 && parts.unique === parts.count,
      `${parts.count} parts · ${parts.unique} unique · ${parts.codes.slice(0, 4).join(', ')}…`)
    const worktopCodes = parts.codes.filter((code) => /^WT-\d\d$/.test(code))
    record('Both worktops are parts of the run', worktopCodes.length === 2, worktopCodes.join(', '))

    const hardware = await text(client, '[data-hardware-list]')
    const hardwareRows = await count(client, '[data-hardware-list] tbody tr')
    record('Hardware list orders the Häfele sliding gear',
      /404\.19\.320/.test(hardware) && /404\.20\.340/.test(hardware) && /404\.14\.313/.test(hardware),
      `${hardwareRows} rows · ${(hardware.match(/Häfele[^\n]*/g) || []).filter((line) => /404\./.test(line)).join(' | ')}`)
    record('Hardware list orders the adjustable feet and the cabinet hangers',
      /Kājas/.test(hardware) && /skapīšu uzkare/i.test(hardware) && /80 mm/.test(hardware),
      hardware.split('\n').filter((line) => /Kājas|uzkare|80 mm/i.test(line)).slice(0, 4).join(' | '))

    // The existing split button must see the composition project, not a single piece.
    const before = await count(client, '.tree-mesh-name')
    const split = await click(client, '[data-project-split]')
    await waitFor(async () => (await count(client, '.tree-mesh-name')) > before, 'split parts in the scene', 240000)
    await sleep(1200)
    const after = await count(client, '.tree-mesh-name')
    record('Split into machined parts on the whole run', split && after > before + 5, `${before} → ${after} bodies`)

    // The BOM walks the scene, so a real bill means every part really landed there.
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="bom"]')?.click()`)
    await sleep(900)
    const bomRows = await count(client, '[role="dialog"] [data-tab-pane="active"] tbody tr')
    const bomText = await text(client, '[role="dialog"] [data-tab-pane="active"]')
    record('BOM lists the parts of the whole run', bomRows >= 40 && /kg/.test(bomText), `${bomRows} BOM rows`)

    const errors = (await client.evaluate('window.__symcadErrors || []'))
      .filter((line) => !/ResizeObserver|Download the React DevTools|WebGL|context lost/i.test(line))
    record('No renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }

  const failed = results.filter((entry) => !entry.ok)
  log(`\n${results.length - failed.length}/${results.length} checks passed`)
  for (const entry of failed) log('FAILED:', entry.name, entry.detail)
  process.exitCode = failed.length ? 1 : 0
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
