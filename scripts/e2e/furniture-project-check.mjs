import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, outDir, exitChild, killApp } from './lib.mjs'

/**
 * End-to-end check of the whole-furniture path: build a cabinet, split it into
 * machined parts, generate the combined G-code and export the printed labels
 * with a real QR code.
 */
// A fixed port can still be in Windows TIME_WAIT after a killed run, which
// breaks the DevTools server; derive a fresh one unless the caller chose it.
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12000 + (process.pid % 1000))
const exportDir = join(outDir, 'furniture-project-export')
rmSync(exportDir, { recursive: true, force: true })
mkdirSync(exportDir, { recursive: true })
process.env.SYMCAD_TEST_EXPORT_DIR = exportDir

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

const newest = (extension, prefix = '') => {
  const files = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith(extension) && name.startsWith(prefix))
  if (!files.length) return { file: '', contents: '' }
  const file = join(exportDir, files.sort().at(-1))
  return { file, contents: readFileSync(file, 'utf8') }
}

const main = async () => {
  const { child, client } = await launch(port, 'furniture-project')
  try {
    await sleep(1200)
    await client.evaluate(`(() => {
      // A previous run keeps its own saved piece and fitting in the app
      // profile; drop those, but keep the samples the app ships.
      try {
        const key = 'symcad.furnitureLibrary.v1'
        const stored = JSON.parse(localStorage.getItem(key) || '[]')
        localStorage.setItem(key, JSON.stringify(stored.filter((entry) => !/^E2E /.test(entry.name || ''))))
        localStorage.removeItem('symcad.hardwareLibrary.v1')
      } catch {}
      const buttons = [...document.querySelectorAll('button')]
      const hit = buttons.find((b) => /darbviet|workspace|рабоч|arbeits|darbo|töö|жұмыс/i.test(b.textContent || ''))
      if (hit) { hit.click(); return true }
      return false
    })()`)
    await sleep(1600)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    const ribbonButtons = await client.evaluate(`(() => ({
      project: Boolean(document.querySelector('[data-command="manufacturingProject"]')),
      labels: Boolean(document.querySelector('[data-command="manufacturingLabels"]')),
    }))()`)
    record('Ribbon shortcuts for projects and labels', ribbonButtons.project && ribbonButtons.labels, JSON.stringify(ribbonButtons))
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(700)

    // A function window has to use the whole screen, on a laptop and on a phone.
    const dialogSize = await client.evaluate(`(() => {
      const panel = document.querySelector('[role="dialog"] > div')
      if (!panel) return { ok: false }
      const box = panel.getBoundingClientRect()
      return { ok: true, width: Math.round(box.width), height: Math.round(box.height), winW: window.innerWidth, winH: window.innerHeight }
    })()`)
    record('The function window fills the whole screen',
      dialogSize.ok && dialogSize.width === dialogSize.winW && dialogSize.height === dialogSize.winH,
      `${dialogSize.width}×${dialogSize.height} of ${dialogSize.winW}×${dialogSize.winH}`)

    const tabs = await client.evaluate(`[...document.querySelectorAll('[role="dialog"] nav button')].map((b) => b.dataset.tabKey)`)
    record('Project and label tabs', tabs.includes('project') && tabs.includes('labels'), tabs.join(','))

    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)
    // The catalogue is the front door: every trade section, a drawing of the
    // highlighted model and a button that opens it as an editable project.
    const catalog = await client.evaluate(`(() => {
      const card = document.querySelector('[data-furniture-catalog]')
      return {
        card: Boolean(card),
        sections: card ? card.querySelectorAll('[data-catalog-section] option').length : 0,
        rows: card ? card.querySelectorAll('[data-catalog-select]').length : 0,
        preview: Boolean(card?.querySelector('[data-catalog-preview] svg')),
        open: Boolean(card?.querySelector('[data-catalog-open]')),
      }
    })()`)
    record('Furniture catalogue covers every section', catalog.card && catalog.sections === 10 && catalog.rows >= 50 && catalog.preview && catalog.open, JSON.stringify(catalog))
    // Same promise as the library rows: a model is recognised from its own
    // panels before it is opened, not guessed from the name.
    const catalogDrawings = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-catalog-row-preview]')]
      return {
        rows: rows.length,
        drawn: rows.filter((row) => row.querySelector('svg polygon')).length,
        listed: document.querySelectorAll('[data-catalog-list] tbody tr').length,
      }
    })()`)
    record('Every catalogue row shows a drawing of the piece',
      catalogDrawings.rows > 10 && catalogDrawings.drawn === catalogDrawings.rows && catalogDrawings.listed === catalogDrawings.rows,
      `${catalogDrawings.drawn}/${catalogDrawings.rows} drawings · ${catalogDrawings.listed} rows`)
    // A model is bought together with its fittings, so the card has to say
    // which hinges, runners, connectors, dowels and legs the piece is made
    // with — not just its size and finish.
    const catalogHardware = await client.evaluate(`(() => {
      const block = document.querySelector('[data-catalog-hardware]')
      return {
        block: Boolean(block),
        rows: block ? block.querySelectorAll('tbody tr').length : 0,
        text: block?.innerText || '',
      }
    })()`)
    record('The catalogue lists the fittings of the selected model',
      catalogHardware.block && catalogHardware.rows >= 4 && /Blum|Häfele|GTV|Hettich|Lamello/.test(catalogHardware.text),
      `${catalogHardware.rows} fittings · ${catalogHardware.text.split('\n').slice(0, 3).join(' / ')}`)
    const switched = await client.evaluate(`(() => {
      const select = document.querySelector('[data-catalog-section]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'dining')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    const dining = await client.evaluate(`(() => {
      const card = document.querySelector('[data-furniture-catalog]')
      return {
        rows: card ? card.querySelectorAll('[data-catalog-select]').length : 0,
        name: card?.querySelector('[data-catalog-preview]')?.getAttribute('title') || '',
      }
    })()`)
    record('Catalogue section switches the model list', switched && dining.rows >= 6 && /galds|sols/i.test(dining.name), `${dining.rows} rows · ${dining.name}`)
    const diningHardware = await client.evaluate(`document.querySelector('[data-catalog-hardware]')?.innerText || ''`)
    record('The fittings follow the model that is highlighted',
      /dībel|Dowels|Шкант/i.test(diningHardware) && !/Kājas|Legs|Опоры|Füße|Kojelės|Jalad|Аяқтар/.test(diningHardware),
      diningHardware.split('\n').slice(0, 4).join(' / '))
    // Electron flushes localStorage asynchronously, so a killed run may leave
    // the library empty. The samples button fills in the missing starter
    // pieces without touching a saved piece.
    const seeded = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.furnitureLibrary.v1') || '[]')
      if (stored.length >= 18) return false
      document.querySelector('[data-library-samples]')?.click()
      return true
    })()`)
    if (seeded) await sleep(1200)

    // A fresh profile must not open an empty library: every category has a
    // ready-made piece, and the kitchen comes in two handle variants.
    const samples = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.furnitureLibrary.v1') || '[]')
      const kitchen = stored.filter((entry) => entry.kind === 'kitchen')
      return {
        stored: stored.length,
        rows: document.querySelectorAll('[data-project-library] [data-library-open]').length,
        kinds: new Set(stored.map((entry) => entry.kind)).size,
        bar: kitchen.some((entry) => entry.options.handleType === 'bar'),
        profile: kitchen.some((entry) => entry.options.handleType === 'profile' && entry.options.handleProfile === 'l49'),
        names: kitchen.map((entry) => entry.name).join(' / '),
      }
    })()`)
    record('Library ships a sample for every furniture category', samples.stored === 18 && samples.rows === 18 && samples.kinds === 17, `${samples.stored} samples · ${samples.kinds} kinds`)
    record('Kitchen samples use bar and L-profile handles', samples.bar && samples.profile, samples.names)
    const kindChanged = await client.evaluate(`(() => {
      const select = document.querySelector('[role="dialog"] [data-tab-pane="active"] [data-project-kind]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'kitchen')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(900)
    record('Kitchen project selected', kindChanged, '')
    const create = await client.evaluate(`(() => { const b = document.querySelector('[data-project-create]'); b?.click(); return Boolean(b) })()`)
    await sleep(3500)
    record('Create furniture', create, '')
    const projectText = await client.evaluate(`(document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerText || '')`)
    const upperCodes = (projectText.match(/VG-\d+/g) || []).length
    const lowerCodes = (projectText.match(/VD-\d+/g) || []).length
    record('Upper and lower kitchen cabinets', upperCodes > 5 && lowerCodes > 5, `${lowerCodes} lower · ${upperCodes} upper`)

    // Every piece the library offers can be recognised before it is opened,
    // and the piece just created can be looked at from the inside.
    const look = await client.evaluate(`(() => {
      const inspect = document.querySelector('[data-furniture-inspect]')
      return {
        drawings: document.querySelectorAll('[data-project-library] [data-library-preview] svg').length,
        card: Boolean(inspect),
        canvas: Boolean(inspect?.querySelector('[data-preview-canvas] canvas')),
        parts: inspect ? inspect.querySelectorAll('[data-preview-part]').length : 0,
      }
    })()`)
    record('Every library row shows a drawing of the piece', look.drawings >= 18, `${look.drawings} drawings`)
    record('The created piece opens a 3D look', look.card && look.canvas && look.parts > 10, JSON.stringify(look))
    const shelfClicked = await client.evaluate(`(() => {
      const chip = [...document.querySelectorAll('[data-preview-part]')].find((b) => /plaukt/i.test(b.textContent || ''))
      if (!chip) return false
      chip.click()
      return true
    })()`)
    await sleep(600)
    const shelfInfo = await client.evaluate(`document.querySelector('[data-preview-info]')?.textContent || ''`)
    record('A click on a shelf says how it is held', shelfClicked && /turētāj|savilcēj/i.test(shelfInfo), shelfInfo)
    const rails = await client.evaluate(`[...document.querySelectorAll('[data-preview-part]')].filter((b) => /Rokturu līste/i.test(b.textContent || '')).length`)
    record('L profile rail is a metal part in the 3D look', rails >= 1, `${rails} rails`)
    await client.evaluate(`[...document.querySelectorAll('[data-preview-part]')].find((b) => /Rokturu līste/i.test(b.textContent || ''))?.click()`)
    await sleep(600)
    const railInfo = await client.evaluate(`document.querySelector('[data-preview-info]')?.textContent || ''`)
    record('A click on the rail explains the L profile', rails >= 1 && /L profils atstarp/i.test(railInfo), railInfo)
    // The fittings of the piece are part of the 3D look, and the hidden ones
    // (hinge cups, plates, runners, connectors) are a switch away.
    const fittingLook = await client.evaluate(`(() => {
      const inspect = document.querySelector('[data-furniture-inspect]')
      if (!inspect) return { ok: false }
      const toggle = inspect.querySelector('[data-preview-hidden]')
      const showFittings = inspect.querySelector('[data-preview-hardware]')
      const before = inspect.querySelectorAll('[data-preview-part]').length
      toggle?.click()
      return { ok: true, before, toggle: Boolean(toggle), showFittings: Boolean(showFittings), text: [...inspect.querySelectorAll('[data-preview-part]')].map((b) => b.textContent || '').join(' | ') }
    })()`)
    await sleep(700)
    const fittingAfter = await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.querySelectorAll('[data-preview-part]').length || 0`)
    record('The 3D look lists the fittings of the piece',
      fittingLook.ok && fittingLook.showFittings && /Furnitūra mēbelē/i.test(fittingLook.text), fittingLook.text)
    record('Hidden fittings can be shown inside the piece',
      fittingLook.toggle && fittingAfter > fittingLook.before, `${fittingLook.before} → ${fittingAfter} parts`)
    await client.evaluate(`document.querySelector('[data-preview-hidden]')?.click()`)
    await client.evaluate(`document.querySelector('[data-preview-open]')?.click()`)
    await sleep(500)
    const opened = await client.evaluate(`[...document.querySelectorAll('[data-preview-part]')].filter((b) => Number(getComputedStyle(b).opacity) < 1).length`)
    record('The fronts open to show the inside', opened > 0, `${opened} fronts open`)
    const worktopRows = (projectText.match(/× 38/g) || []).length
    record('Worktop only on the lower run', worktopRows === 1, `${worktopRows} rows with 38 mm`)
    const hardware = await client.evaluate(`(() => ({
      selects: document.querySelectorAll('[data-hardware-options] select').length,
      list: document.querySelector('[data-hardware-list]')?.innerText || '',
    }))()`)
    record('Hardware library selectors', hardware.selects >= 4, `${hardware.selects} selects`)
    record('Hardware list counts fittings', /Hinges|Eņģes|Петли|Scharniere|Петлі|Vyriai|Hinged|Ілмектер/i.test(hardware.list), hardware.list.split('\n').slice(0, 4).join(' / '))
    const profileOptions = await client.evaluate(`[...document.querySelectorAll('[data-hardware-options] select')].map((select) => [...select.options].map((option) => option.value))`)
    record('Three routed handle profile models', ['l49', 'l53', 'c70'].every((value) => profileOptions.some((values) => values.includes(value))), profileOptions.map((values) => values.join('/')).join(' | '))
    record('Hardware list carries the profile model', /L 23 × 49\.3/.test(hardware.list), (hardware.list.match(/L 23[^\n]*/) || [''])[0])
    const connectorOptions = await client.evaluate(`[...document.querySelectorAll('[data-hardware-options] select')].flatMap((select) => [...select.options].map((option) => option.value))`)
    record('Connector systems include dowel + Minifix, Genifix and Cabineo', ['dowelMinifix', 'genifix', 'cabineo'].every((value) => connectorOptions.includes(value)), connectorOptions.join('/'))

    // Edit a door: change the hinge cup diameter and the front ABS edge.
    const doorSelected = await client.evaluate(`(() => {
      const select = document.querySelector('[data-part-editor] select')
      if (!select) return { ok: false, options: [] }
      const option = [...select.options].find((entry) => /door|durti|двер|tür|durel|uks|есік/i.test(entry.textContent || ''))
      if (!option) return { ok: false, options: [...select.options].map((entry) => entry.textContent) }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, option.value)
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true, value: option.value }
    })()`)
    await sleep(800)
    record('Part editor exposes a door', doorSelected.ok, doorSelected.value ?? JSON.stringify(doorSelected.options).slice(0, 120))

    const selectPart = async (pattern) => client.evaluate(`(() => {
      const select = document.querySelector('[data-part-editor] select')
      if (!select) return null
      const option = [...select.options].find((entry) => ${pattern}.test(entry.textContent || ''))
      if (!option) return null
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, option.value)
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return option.textContent
    })()`)
    const featureList = async () => JSON.parse(await client.evaluate(`document.querySelector('[data-part-editor]')?.dataset.featureList || '[]'`))
    const doorRebates = (await featureList()).filter((feature) => feature.kind === 'groove' && Math.abs(feature.depth - 1.7) < 0.01)
    record('Handle profile milled into the base door top edge', doorRebates.length >= 5 && doorRebates.every((feature) => feature.y < 23), `${doorRebates.length} grooves`)
    // The rail sits in the reveal; the side panels themselves stay plain.
    const sideSelected = await selectPart('/sān|боков|seite|šon|külg|бүйір|side/i')
    await sleep(600)
    const sideRebates = (await featureList()).filter((feature) => feature.kind === 'groove' && Math.abs(feature.depth - 1.7) < 0.01)
    record('Side panels stay plain under the profile rail', Boolean(sideSelected) && sideRebates.length === 0,
      `${sideSelected ?? 'no side'} · ${sideRebates.length} grooves`)
    await selectPart('/durti|door|двер|tür|durel|uks|есік/i')
    await sleep(400)
    const hingeSet = await client.evaluate(`(() => {
      const input = document.querySelector('[data-hinge-cup] input')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, '26')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    const hingeValue = await client.evaluate(`document.querySelector('[data-hinge-cup] input')?.value`)
    record('Hinge cup diameter editable', hingeSet && hingeValue === '26', String(hingeValue))

    // The front edge band, addressed by name: other selects (part, material)
    // come and go around it, so an index would silently point at the wrong one.
    const edgeSet = await client.evaluate(`(() => {
      const front = document.querySelector('[data-part-editor] select[data-part-edge="front"]')
      if (!front) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(front, '2')
      front.dispatchEvent(new Event('change', { bubbles: true }))
      return front.value === '2'
    })()`)
    await sleep(500)
    record('ABS edge position and thickness editable', edgeSet, '')
    const switchedProfile = await client.evaluate(`(() => {
      const select = [...document.querySelectorAll('[data-hardware-options] select')].find((entry) => [...entry.options].some((option) => option.value === 'c70'))
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'c70')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(1200)
    // Changing a hardware option rebuilds the bill of parts, so create the
    // furniture again before reading the new rebate depth.
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(3000)
    const doorAgain = await selectPart('/durti|door|двер|tür|durel|uks|есік/i')
    await sleep(600)
    const afterSwitch = await featureList()
    const cRebates = afterSwitch.filter((feature) => feature.kind === 'groove' && Math.abs(feature.depth - 3) < 0.01)
    record('Profile model switch changes the rebate depth', switchedProfile && cRebates.length >= 5, `${cRebates.length} grooves at 3 mm · switched=${switchedProfile} · part=${doorAgain ?? 'none'} · ${JSON.stringify(afterSwitch.slice(0, 3))}`)
    const rebuild = await client.evaluate(`(() => { const b = document.querySelector('[data-part-rebuild]'); b?.click(); return Boolean(b) })()`)
    await sleep(2500)
    record('Rebuild the edited furniture', rebuild, '')

    const before = await client.evaluate(`document.querySelectorAll('.tree-mesh-name').length`)
    const split = await client.evaluate(`(() => { const b = document.querySelector('[data-project-split]'); b?.click(); return Boolean(b) })()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('.tree-mesh-name').length`)) > before, 'split parts', 180000)
    const after = await client.evaluate(`document.querySelectorAll('.tree-mesh-name').length`)
    record('Split into machined parts', split && after > before + 5, `${before} → ${after}`)
    await sleep(1500)

    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="labels"]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-label-preview] svg').length`)) >= 2, 'label preview', 20000)
    await sleep(400)
    const label = await client.evaluate(`(() => {
      const preview = document.querySelector('[data-label-preview]')
      return { html: preview?.innerHTML || '', qr: (preview?.querySelectorAll('svg').length ?? 0) >= 2, text: preview?.innerText || '' }
    })()`)
    record('Label preview with a QR code', label.qr, `${label.text.length} chars, ${(label.html.match(/<svg/g) || []).length} SVGs`)
    record('Edge-band values on the label', /0\.6|0,6/.test(label.text), '')

    // The label can be resized and sent straight to a label or office printer.
    const printTools = await client.evaluate(`(() => ({
      one: Boolean(document.querySelector('[data-label-print]')),
      sheet: Boolean(document.querySelector('[data-label-print-sheet]')),
      width: Boolean(document.querySelector('[data-label-width] input')),
      height: Boolean(document.querySelector('[data-label-height] input')),
    }))()`)
    record('Labels can be edited and printed directly', printTools.one && printTools.sheet && printTools.width && printTools.height, JSON.stringify(printTools))
    const widthEdited = await client.evaluate(`(() => {
      const input = document.querySelector('[data-label-width] input')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, '70')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(900)
    const labelStyle = await client.evaluate(`document.querySelector('[data-label-preview] .label')?.getAttribute('style') || ''`)
    record('Edited label size reaches the live preview', widthEdited && /--label-w:\s*70mm/.test(labelStyle), labelStyle.slice(0, 90))

    await client.evaluate(`document.querySelector('[data-label-export]')?.click()`)
    await sleep(2200)
    const labels = newest('.html', 'part-labels')
    const svgCount = (labels.contents.match(/<svg/g) || []).length
    record('Printable label sheet exported', svgCount >= 20 && /shape-rendering="crispEdges"/.test(labels.contents) && /VD-|VG-/.test(labels.contents), `${svgCount} SVGs · ${labels.file.split(/[\\/]/).at(-1)}`)

    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(600)
    await client.evaluate(`document.querySelector('[data-project-gcode]')?.click()`)
    await sleep(2500)
    const gcode = newest('.nc', 'furniture-run')
    record('Combined G-code for every part', /PART V[GD]-/.test(gcode.contents) && /M0/.test(gcode.contents) && /M30/.test(gcode.contents), gcode.file.split(/[\\/]/).at(-1))
    record('G-code carries the edge banding', /edge banding/.test(gcode.contents), '')

    // A shop without a CNC gets a free cut list generated inside SymCad; no
    // account, paid service or external site is involved.
    const outputSet = await client.evaluate(`(() => {
      const select = document.querySelector('[data-project-output]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'cutService')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(900)
    const service = await client.evaluate(`(() => ({
      card: Boolean(document.querySelector('[data-project-service]')),
      labels: Boolean(document.querySelector('[data-project-service-labels]')),
      csv: Boolean(document.querySelector('[data-project-cutlist-csv]')),
      copy: Boolean(document.querySelector('[data-project-cutlist-copy]')),
      paidLink: Boolean(document.querySelector('[data-project-smartcut-open]')) || /smartcut/i.test(document.querySelector('[data-project-service]')?.innerText || ''),
      summary: document.querySelector('[data-service-summary]')?.innerText || '',
    }))()`)
    record('Free cut-list tools are built in (CSV, copy, labels)', outputSet && service.card && service.csv && service.copy && service.labels && !service.paidLink && /ABS/.test(service.summary), service.summary)
    await client.evaluate(`document.querySelector('[data-project-cutlist-csv]')?.click()`)
    await sleep(2200)
    const cut = newest('.csv', 'cut-list')
    const rows = cut.contents.trim().split(/\r?\n/)
    record('Cut list exported with local columns', rows.length >= 20 && /Nr\.;Detaļa;Platums;Augstums.*;Skaits;Materiāls;Biezums;ABS/.test(rows[0]) && /VD-01;.*;560;/.test(cut.contents), `${rows.length} rows · ${cut.file.split(/[\\/]/).at(-1)}`)
    record('Cut list carries the ABS edges', /F1 B0\.6/.test(cut.contents), '')

    // The sheet drawing for a format saw: allowance, grain and A4 print.
    const layout = await client.evaluate(`(() => ({
      card: Boolean(document.querySelector('[data-project-cutlayout]')),
      preview: Boolean(document.querySelector('[data-cutlayout-preview] svg')),
      print: Boolean(document.querySelector('[data-cutlayout-print]')),
      save: Boolean(document.querySelector('[data-cutlayout-html]')),
      summary: document.querySelector('[data-cutlayout-summary]')?.innerText || '',
    }))()`)
    record('Free cutting layout draws each sheet for the saw', layout.card && layout.preview && layout.print && layout.save && /%/.test(layout.summary), layout.summary)
    const allowanceSet = await client.evaluate(`(() => {
      const set = (root, value) => {
        const input = document.querySelector(root + ' input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, String(value))
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
      return set('[data-cutlayout-allow-w]', 15) && set('[data-cutlayout-allow-h]', 15)
    })()`)
    await sleep(1400)
    const allowanceSummary = await client.evaluate(`document.querySelector('[data-cutlayout-summary]')?.innerText || ''`)
    record('Sawing allowance changes the cut sizes', allowanceSet && /\+15\/\+15/.test(allowanceSummary), allowanceSummary)
    await client.evaluate(`document.querySelector('[data-cutlayout-html]')?.click()`)
    await sleep(2200)
    const layoutFile = newest('.html', 'cut-layout')
    record('Printable A4 layout carries the cut sequence', /@page/.test(layoutFile.contents) && /<svg/.test(layoutFile.contents)
      && /\+15 \/ \+15/.test(layoutFile.contents) && /R1/.test(layoutFile.contents),
    `${layoutFile.file.split(/[\\/]/).at(-1)} · ${(layoutFile.contents.match(/<svg/g) || []).length} sheets`)

    // A finished piece goes into the library with its edited parts.
    const nameSet = await client.evaluate(`(() => {
      const input = document.querySelector('[data-library-name]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, 'E2E virtuve')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-project-save]')?.click()`)
    await sleep(900)
    const library = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.furnitureLibrary.v1') || '[]')
      return {
        stored: stored.length,
        name: stored[0]?.name || '',
        parts: stored[0]?.parts?.length || 0,
        rows: document.querySelectorAll('[data-project-library] [data-library-open]').length,
      }
    })()`)
    const expectedRows = samples.stored + 1
    record('Finished furniture saved to the library', nameSet && library.stored === expectedRows && library.rows === expectedRows && library.name === 'E2E virtuve' && library.parts > 20, `${library.name} · ${library.parts} parts · ${library.stored} rows`)
    await client.evaluate(`document.querySelector('[data-project-library] [data-library-open]')?.click()`)
    await sleep(1800)
    const reopened = await client.evaluate(`document.querySelectorAll('.tree-mesh-name').length`)
    record('Library piece opens again with its geometry', reopened > 0, `${reopened} bodies`)

    // A custom fitting is saved with the shop's own drill size.
    const fittingName = await client.evaluate(`(() => {
      const input = document.querySelector('[data-fitting-name]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, 'Manas vadotnes')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(300)
    const beforeFeatures = (JSON.parse(await client.evaluate(`document.querySelector('[data-part-editor]')?.dataset.featureList || '[]'`))).length
    await client.evaluate(`document.querySelector('[data-fitting-save]')?.click()`)
    await sleep(700)
    const storedFitting = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.hardwareLibrary.v1') || '[]')
      return { count: stored.length, name: stored[0]?.name || '', diameter: stored[0]?.diameter ?? 0 }
    })()`)
    record('Custom fitting saved with its drill size', fittingName && storedFitting.count === 1 && storedFitting.name === 'Manas vadotnes' && storedFitting.diameter > 0, `${storedFitting.name} Ø${storedFitting.diameter}`)
    await client.evaluate(`document.querySelector('[data-fitting-add]')?.click()`)
    await sleep(600)
    const afterFeatures = (JSON.parse(await client.evaluate(`document.querySelector('[data-part-editor]')?.dataset.featureList || '[]'`))).length
    record('Custom fitting added to the selected part', afterFeatures > beforeFeatures, `${beforeFeatures} → ${afterFeatures}`)

    // Another maker's model is added with its own sizes and ordered with the piece.
    const ownTyped = await client.evaluate(`(() => {
      const set = (selector, value) => {
        const input = document.querySelector(selector)
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
      return set('[data-own-brand]', 'Hettich') && set('[data-own-model]', 'Sensys 8645i') && set('[data-own-size]', 'Ø35 × 12.5')
    })()`)
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-own-add]')?.click()`)
    await sleep(700)
    const ownStored = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.fittingModels.v1') || '[]')
      return { rows: document.querySelectorAll('[data-own-attach]').length, id: stored[0]?.id || '', brand: stored[0]?.brand || '', model: stored[0]?.model || '', size: stored[0]?.size || '' }
    })()`)
    record('Another maker is added with its model and sizes',
      ownTyped && ownStored.rows >= 1 && ownStored.brand === 'Hettich' && ownStored.model === 'Sensys 8645i' && ownStored.size === 'Ø35 × 12.5',
      `${ownStored.brand} · ${ownStored.model} · ${ownStored.size}`)

    // A real image file is chosen through the model's file input and stored
    // with the model, so the catalogue shows the maker's own picture.
    const fittingImage = join(outDir, 'own-fitting.png')
    writeFileSync(fittingImage, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAWklEQVR42u3OMQEAAAgDoC251a3gLwSgOXLVkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkiRJkqSXBqgBAQGvV2wAAAAASUVORK5CYII=', 'base64'))
    const dom = await client.send('DOM.getDocument', {})
    const fileInput = await client.send('DOM.querySelector', { nodeId: dom.root.nodeId, selector: '[data-own-image]' })
    if (fileInput?.nodeId) await client.send('DOM.setFileInputFiles', { files: [fittingImage], nodeId: fileInput.nodeId })
    await sleep(900)
    await client.evaluate(`(() => {
      const set = (selector, value) => {
        const input = document.querySelector(selector)
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
      return set('[data-own-brand]', 'Blum') && set('[data-own-model]', 'CLIP top ar attēlu') && set('[data-own-size]', 'Ø35 × 13')
    })()`)
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-own-add]')?.click()`)
    await sleep(900)
    const ownPicture = await client.evaluate(`(() => {
      const stored = JSON.parse(localStorage.getItem('symcad.fittingModels.v1') || '[]')
      const model = stored.find((entry) => entry.model === 'CLIP top ar attēlu')
      return {
        files: document.querySelector('[data-own-image]')?.files?.length || 0,
        image: model && model.image ? String(model.image).slice(0, 22) : '',
        preview: Boolean(model && document.querySelector('[data-own-preview="' + model.id + '"]')),
      }
    })()`)
    record('A real image file is stored with the fitting model',
      ownPicture.files === 1 && ownPicture.image.startsWith('data:image/') && ownPicture.preview,
      `${ownPicture.files} file · ${ownPicture.image}`)

    // A base unit can be closed with two narrow rails instead of a full top.
    const railPick = await client.evaluate(`(() => {
      const select = document.querySelector('[data-project-carcass-top]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'rails')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(1000)
    const railsSeen = await client.evaluate(`(() => ({
      state: Boolean(document.querySelector('[data-project-rail-state]')),
      text: /Priekšējā šķērsriba|Front cross rail|Передняя поперечина/i.test(document.body.innerText),
    }))()`)
    record('A base unit is closed with two cross rails', railPick && railsSeen.state && railsSeen.text, JSON.stringify(railsSeen))

    // The whole job is nested on a sheet and walked before the G-code.
    await client.evaluate(`document.querySelector('[data-sheet-sim-run]')?.click()`)
    await sleep(1800)
    const sheetWalk = await client.evaluate(`(() => {
      const range = document.querySelector('[data-sheet-sim-step]')
      return {
        svg: Boolean(document.querySelector('[data-sheet-sim-view] svg')),
        pieces: document.querySelectorAll('[data-sheet-sim-view] rect').length,
        steps: range ? Number(range.max) + 1 : 0,
        summary: document.querySelector('[data-sheet-sim-summary]')?.innerText || '',
      }
    })()`)
    await client.evaluate(`(() => {
      const range = document.querySelector('[data-sheet-sim-step]')
      if (!range) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(range, range.max)
      range.dispatchEvent(new Event('input', { bubbles: true }))
      range.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(800)
    const sheetHead = await client.evaluate(`document.querySelectorAll('[data-sheet-sim-view] [data-sheetsim-head]').length`)
    record('The whole job is walked on a 2800 × 2070 sheet',
      sheetWalk.svg && sheetWalk.pieces > 5 && sheetWalk.steps > 20 && sheetHead >= 1,
      `${sheetWalk.steps} steps · ${sheetHead} heads · ${sheetWalk.summary}`)
    await client.evaluate(`document.querySelector('[data-own-attach="${ownStored.id}"]')?.click()`)
    await sleep(900)
    const ownOrdered = await client.evaluate(`(() => ({
      line: document.querySelector('[data-own-attached]')?.textContent || '',
      bill: document.querySelector('[data-hardware-list]')?.innerText || '',
    }))()`)
    record('The added model is ordered with the piece',
      /Hettich/.test(ownOrdered.line) && /Sensys 8645i/.test(ownOrdered.bill), ownOrdered.line)

    // The Genifix/Cabineo starting sizes are visible and editable, with a
    // prompt to verify them against the maker's drawing.
    const picked = await client.evaluate(`(() => {
      const select = [...document.querySelectorAll('[data-hardware-options] select')].find((entry) => [...entry.options].some((option) => option.value === 'genifix'))
      if (!select) return false
      select.value = 'genifix'
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(600)
    const sizes = await client.evaluate(`(() => {
      const block = document.querySelector('[data-connector-sizes]')
      return { inputs: block ? block.querySelectorAll('input[type=number]').length : 0, text: block ? block.textContent : '' }
    })()`)
    record('Genifix sizes are editable starting values', picked && sizes.inputs >= 5 && /sākuma vērtības/i.test(sizes.text), `${sizes.inputs} inputs`)

    // The wardrobe sample carries its hanging rail for coats.
    await client.evaluate(`document.querySelector('[data-library-open="sample-wardrobe"]')?.click()`)
    await sleep(1600)
    const railChip = await client.evaluate(`(() => [...document.querySelectorAll('[data-preview-part]')].find((b) => /štanga/i.test(b.textContent || ''))?.textContent || '')()`)
    record('Wardrobe sample shows its hanging rail', /štanga/i.test(railChip), railChip)

    // Deleted samples can be brought back without rebuilding anything.
    await client.evaluate(`localStorage.setItem('symcad.furnitureLibrary.v1', '[]')`)
    await client.evaluate(`document.querySelector('[data-library-samples]')?.click()`)
    await sleep(900)
    const restored = await client.evaluate(`document.querySelectorAll('[data-project-library] [data-library-open]').length`)
    record('Add-samples button restores the whole starter library', restored === samples.stored, `${restored} rows`)

    // A bar handle is ordered by family and then by length, and the bill has to
    // name the family the shop picked with the centres of that length.
    const handlePicked = await client.evaluate(`(() => {
      const type = [...document.querySelectorAll('select')].find((select) => [...select.options].some((option) => option.value === 'recessed'))
      if (!type) return { ok: false }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(type, 'bar')
      type.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true }
    })()`)
    await sleep(900)
    const handleModels = await client.evaluate(`(() => {
      const select = document.querySelector('[data-handle-model]')
      if (!select) return { models: 0 }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      const boros = [...select.options].find((option) => option.value === 'hafele-boros')
      if (boros) { setter.call(select, boros.value); select.dispatchEvent(new Event('change', { bubbles: true })) }
      return { models: select.options.length }
    })()`)
    await sleep(900)
    const handleLengths = await client.evaluate(`(() => {
      const select = document.querySelector('[data-handle-length]')
      if (!select) return { options: [] }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      const choice = [...select.options].find((option) => option.value === '192')
      if (choice) { setter.call(select, choice.value); select.dispatchEvent(new Event('change', { bubbles: true })) }
      return { options: [...select.options].map((option) => option.textContent) }
    })()`)
    await sleep(900)
    const handleBill = await client.evaluate(`document.querySelector('[data-hardware-list]')?.innerText || ''`)
    record('A bar handle is chosen by family and length',
      handlePicked.ok && handleModels.models >= 4 && handleLengths.options.length >= 3
        && /Boros/.test(handleBill) && /C 192 · L 234 mm/.test(handleBill),
      `${handleModels.models} models · ${handleLengths.options.join(' / ')} · ${(handleBill.match(/Boros[^\n]*/) || [''])[0]}`)

    // A knob has no length, so the model and its diameter have to carry the row.
    const knobPicked = await client.evaluate(`(() => {
      const type = [...document.querySelectorAll('select')].find((select) => [...select.options].some((option) => option.value === 'recessed'))
      if (!type) return { ok: false }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(type, 'knob')
      type.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true }
    })()`)
    await sleep(900)
    const knobModels = await client.evaluate(`(() => {
      const select = document.querySelector('[data-handle-model]')
      if (!select) return { models: 0, text: '' }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      const terni = [...select.options].find((option) => option.value === 'gtv-terni')
      if (terni) { setter.call(select, terni.value); select.dispatchEvent(new Event('change', { bubbles: true })) }
      return { models: select.options.length, text: terni ? terni.textContent : '' }
    })()`)
    await sleep(900)
    const knobBill = await client.evaluate(`document.querySelector('[data-hardware-list]')?.innerText || ''`)
    record('A knob is bought by model with its diameter',
      knobPicked.ok && knobModels.models >= 4 && /GTV/.test(knobBill) && /Ø30 × 29/.test(knobBill),
      `${knobModels.models} knobs · ${knobModels.text} · ${(knobBill.match(/GTV[^\n]*/) || [''])[0]}`)

    record('Export directory is not empty', existsSync(exportDir) && readdirSync(exportDir).length >= 2, readdirSync(exportDir).join(', '))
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
