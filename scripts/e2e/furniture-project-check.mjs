import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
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
      if (stored.length >= 19) return false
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
    record('Library ships a sample for every furniture category', samples.stored === 19 && samples.rows === 19 && samples.kinds === 17, `${samples.stored} samples · ${samples.kinds} kinds`)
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
    const zoomTools = await client.evaluate(`(() => {
      const inspect = document.querySelector('[data-furniture-inspect]')
      return ['[data-preview-zoom-in]', '[data-preview-zoom-out]', '[data-preview-zoom-fit]']
        .map((selector) => Boolean(inspect?.querySelector(selector)))
    })()`)
    record('The 3D look can zoom in, out and fit the piece', zoomTools.every(Boolean), zoomTools.join(','))
    const legChips = await client.evaluate(`[...document.querySelectorAll('[data-preview-part]')].filter((b) => /^Kājas$/i.test((b.textContent || '').trim())).length`)
    record('The 3D look carries the adjustable legs as their own part', legChips >= 1, `${legChips} legs`)
    // The shop can send a picture of the piece to a customer without taking a
    // screenshot of the whole window.
    await client.evaluate(`document.querySelector('[data-preview-save]')?.click()`)
    await sleep(1200)
    const previewFile = readdirSync(exportDir).find((name) => /^SymCad-.*\.png$/i.test(name)) ?? ''
    const previewSize = previewFile ? statSync(join(exportDir, previewFile)).size : 0
    record('The 3D look saves a picture of the piece', previewSize > 2000, previewFile ? `${previewFile} · ${previewSize} bytes` : 'missing')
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
      // A closed piece hides its hinge cups and runners in real life, so the
      // switch starts off; turning it on must add them to the 3D look.
      const chips = () => [...inspect.querySelectorAll('[data-preview-part]')].map((b) => b.textContent || '')
      const before = chips().length
      const text = chips().join(' | ')
      const label = toggle?.closest('label')?.textContent || ''
      const checkedBefore = Boolean(toggle?.checked)
      toggle?.click()
      return { ok: true, before, toggle: Boolean(toggle), showFittings: Boolean(showFittings), text, label, checkedBefore }
    })()`)
    await sleep(700)
    const fittingAfter = await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.querySelectorAll('[data-preview-part]').length || 0`)
    const afterText = await client.evaluate(`[...document.querySelectorAll('[data-furniture-inspect] [data-preview-part]')].map((b) => b.textContent || '').join(' | ')`)
    record('The 3D look lists the fittings of the piece',
      fittingLook.ok && fittingLook.showFittings && /Furnitūra mēbelē/i.test(fittingLook.text), fittingLook.text)
    record('Hidden joinery appears when the switch is on',
      fittingLook.toggle && !fittingLook.checkedBefore && /Slēptā furnitūra/i.test(afterText) && fittingAfter > fittingLook.before,
      `${fittingLook.before} → ${fittingAfter} parts with the switch on`)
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
    record('Hardware list counts the adjustable legs and plinth corners',
      /\bKājas\b/i.test(hardware.list) && /Cokola stūris/i.test(hardware.list),
      (hardware.list.match(/Kājas[^\n]*|Cokola stūris[^\n]*/g) || []).join(' / '))
    // A kitchen upper row hangs on a left and a right cabinet hanger; without
    // them the shop cannot fix the wall units.
    const hangerRows = (hardware.list.match(/Uzkare|hanger|навес|Schrankaufhänger|навіс|pakaba|riputus|ілгіш/gi) || []).length
    record('Hardware list counts left and right cabinet hangers', hangerRows >= 2 && /48N0510\.03/.test(hardware.list) && /48N0510\.04/.test(hardware.list),
      (hardware.list.match(/(Uzkare|hanger|навес)[^\n]*/gi) || []).join(' / '))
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

    // The shop must be able to add or remove a shelf or a partition without
    // rebuilding the whole piece from the options.
    const countParts = () => client.evaluate(`document.querySelectorAll('[data-part-select] option').length`)
    const beforeParts = await countParts()
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-part-new-role]')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      if (select) { setter.call(select, 'shelf'); select.dispatchEvent(new Event('change', { bubbles: true })) }
      document.querySelector('[data-part-add-part]')?.click()
      return true
    })()`)
    await sleep(700)
    const afterAdd = await countParts()
    await client.evaluate(`document.querySelector('[data-part-remove-part]')?.click()`)
    await sleep(600)
    const afterRemove = await countParts()
    record('A shelf can be added and removed from the project',
      afterAdd > beforeParts && afterRemove < afterAdd, `${beforeParts} → ${afterAdd} → ${afterRemove} parts`)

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
    // Adding and removing a part moved the selection to the new part; go back
    // to the base door before reading the routed handle profile.
    await selectPart('/durti|door|двер|tür|durel|uks|есік/i')
    await sleep(500)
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

    // ── The shop edits single parts, holes, millings and hardware ───────────
    const readPartEditor = async () => client.evaluate(`(() => {
      const card = document.querySelector('[data-part-editor]')
      const [x, y, z] = (card?.dataset.partAssembly || '0,0,0').split(',').map(Number)
      return { role: card?.dataset.partRole || '', x, y, z, code: card?.dataset.partSelected || '' }
    })()`)
    const setControl = (selector, value) => client.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)})
      if (!element) return false
      const proto = element.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      setter.call(element, ${JSON.stringify(String(value))})
      element.dispatchEvent(new Event('input', { bubbles: true }))
      element.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    const featureCount = async () => (await featureList()).length
    const addFeatureOfKind = async (kind) => {
      const set = await setControl('[data-feature-kind]', kind)
      await client.evaluate(`document.querySelector('[data-part-add]')?.click()`)
      await sleep(500)
      return set
    }
    const removeLastFeature = async () => {
      const clicked = await client.evaluate(`(() => {
        const buttons = [...document.querySelectorAll('[data-part-remove-feature]')]
        if (!buttons.length) return false
        buttons[buttons.length - 1].click()
        return true
      })()`)
      await sleep(500)
      return clicked
    }

    const quickButtons = await client.evaluate(`[...document.querySelectorAll('[data-part-quick-add]')].map((button) => button.dataset.partQuickAdd)`)
    record('Quick hardware buttons for the standard fittings',
      ['hingeCup', 'hingePlate', 'drawerSlide', 'handleHole', 'shelfPinRow', 'connector'].every((kind) => quickButtons.includes(kind)),
      quickButtons.join(','))

    // A shelf at a typed height and count, not just the automatic placement.
    const beforeCustomShelf = await countParts()
    const shelfRoleSet = await setControl('[data-part-new-role]', 'shelf')
    const shelfHeightSet = await setControl('[data-part-new-position]', '320')
    const shelfCountSet = await setControl('[data-part-shelf-count]', '2')
    await client.evaluate(`document.querySelector('[data-part-add-part]')?.click()`)
    await sleep(900)
    const afterCustomShelf = await countParts()
    const customShelf = await readPartEditor()
    record('A shelf is inserted at the typed height and count',
      shelfRoleSet && shelfHeightSet && shelfCountSet && afterCustomShelf >= beforeCustomShelf + 2
        && customShelf.role === 'shelf' && Math.abs(customShelf.y - 320) < 1,
      `${beforeCustomShelf} → ${afterCustomShelf} parts · ${customShelf.role} @ Y ${customShelf.y}`)

    // A partition at a typed X; it splits the shelves it crosses and can be
    // taken out again without losing the rest of the piece.
    const beforeDivider = await countParts()
    const dividerRoleSet = await setControl('[data-part-new-role]', 'divider')
    const dividerXSet = await setControl('[data-part-new-position]', '640')
    await client.evaluate(`document.querySelector('[data-part-add-part]')?.click()`)
    await sleep(900)
    const afterDivider = await countParts()
    const divider = await readPartEditor()
    record('A partition is inserted at the typed X',
      dividerRoleSet && dividerXSet && afterDivider > beforeDivider
        && divider.role === 'divider' && Math.abs(divider.x - 640) < 2,
      `${beforeDivider} → ${afterDivider} parts · ${divider.role} @ X ${divider.x}`)
    await client.evaluate(`document.querySelector('[data-part-remove-part]')?.click()`)
    await sleep(700)
    const afterDividerRemove = await countParts()
    record('The inserted partition can be removed again',
      afterDividerRemove < afterDivider, `${afterDivider} → ${afterDividerRemove} parts`)

    // Every feature row keeps its own remove button: a drilled hole…
    await selectPart('/durti|door|двер|tür|durel|uks|есік/i')
    await sleep(500)
    const beforeHole = await featureCount()
    const holeSet = await addFeatureOfKind('dowel')
    const afterHole = await featureCount()
    const holeRemoved = await removeLastFeature()
    const afterHoleRemove = await featureCount()
    record('A hole feature can be added and removed',
      holeSet && afterHole === beforeHole + 1 && afterHole && holeRemoved && afterHoleRemove === beforeHole,
      `${beforeHole} → ${afterHole} → ${afterHoleRemove} features`)

    // …a milled groove…
    const beforeMilling = await featureCount()
    const millingSet = await addFeatureOfKind('groove')
    const afterMilling = await featureCount()
    const millingRemoved = await removeLastFeature()
    const afterMillingRemove = await featureCount()
    record('A milling/groove feature can be added and removed',
      millingSet && afterMilling === beforeMilling + 1 && millingRemoved && afterMillingRemove === beforeMilling,
      `${beforeMilling} → ${afterMilling} → ${afterMillingRemove} features`)

    // …and a hardware feature (a hinge cup).
    const beforeHardware = await featureCount()
    const hardwareSet = await addFeatureOfKind('hingeCup')
    const afterHardware = await featureCount()
    const hardwareRemoved = await removeLastFeature()
    const afterHardwareRemove = await featureCount()
    record('A hardware (hinge) feature can be added and removed',
      hardwareSet && afterHardware === beforeHardware + 1 && hardwareRemoved && afterHardwareRemove === beforeHardware,
      `${beforeHardware} → ${afterHardware} → ${afterHardwareRemove} features`)

    // Quick-added hardware by kind, then a single "remove all of this kind".
    const quickCupAdded = await client.evaluate(`(() => {
      const button = document.querySelector('[data-part-quick-add="hingeCup"]')
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(600)
    const cupsAfterQuick = (await featureList()).filter((feature) => feature.kind === 'hingeCup').length
    const kindPicked = await setControl('[data-feature-kind]', 'hingeCup')
    await client.evaluate(`document.querySelector('[data-part-remove-kind]')?.click()`)
    await sleep(600)
    const cupsAfterClear = (await featureList()).filter((feature) => feature.kind === 'hingeCup').length
    record('Quick-added hardware can be cleared by kind',
      quickCupAdded && kindPicked && cupsAfterQuick >= 1 && cupsAfterClear === 0,
      `${cupsAfterQuick} hinge cups → ${cupsAfterClear}`)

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

    // The edge setups are the second pass: the same panels turned on edge.
    await client.evaluate(`document.querySelector('[data-sheet-sim-pass="edge"]')?.click()`)
    await sleep(900)
    const edgePass = await client.evaluate(`(() => {
      const range = document.querySelector('[data-sheet-sim-step]')
      const button = document.querySelector('[data-sheet-sim-pass="edge"]')
      return {
        // The active pass is read from its own state, not from a colour: the
        // buttons follow the theme, so a painted accent is no longer a marker.
        active: button?.getAttribute('data-sheet-sim-pass-active') === 'true',
        steps: range ? Number(range.max) + 1 : 0,
        summary: document.querySelector('[data-sheet-sim-passes]')?.innerText || '',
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
    const edgeStrip = await client.evaluate(`(() => ({
      strip: document.querySelectorAll('[data-sheet-sim-view] [data-sheetsim-edge]').length,
      head: document.querySelectorAll('[data-sheet-sim-view] [data-sheetsim-edge-head]').length,
    }))()`)
    record('The edge setups are a second pass with their own strip',
      edgePass.active && edgePass.steps > 1 && edgeStrip.strip === 1 && edgeStrip.head >= 1
        && /Malas|Edges|Кромки/i.test(edgePass.summary),
      `${edgePass.steps} edge steps · ${edgeStrip.head} edge heads · ${edgePass.summary}`)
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
    record('Add-samples button restores the whole starter library', restored >= 19, `${restored} rows`)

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

    // Drawers pull horizontally on a line a set distance below the front top,
    // and the library must offer families outside the old 158–222 mm range.
    const drawerDrop = await client.evaluate(`(() => {
      const input = document.querySelector('[data-drawer-handle-drop]')
      return input ? { ok: true, value: input.value } : { ok: false, value: '' }
    })()`)
    record('Drawer pulls have a top-distance setting', drawerDrop.ok && Number(drawerDrop.value) === 40, String(drawerDrop.value))
    const drawerFamilies = await client.evaluate(`(() => {
      const select = document.querySelector('[data-handle-model]')
      return select ? [...select.options].map((option) => option.value) : []
    })()`)
    record('Short and long handle families are offered',
      ['hafele-como', 'hafele-cora', 'gtv-vega', 'gtv-nova', 'hafele-atrio', 'hafele-linio', 'gtv-largo', 'gtv-tess']
        .every((id) => drawerFamilies.includes(id)),
      drawerFamilies.slice(-8).join(', '))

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

    // A four-door wardrobe is the case the shop complained about: the middle
    // doors need a real partition behind them, and the rail must not run
    // through that partition.
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-catalog-section]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'wardrobes')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-catalog-open-row="four-door-wardrobe"]')?.click()`)
    await sleep(3200)
    await client.evaluate(`document.querySelector('[data-preview-open]')?.click()`)
    await sleep(700)
    const partitions = await client.evaluate(`(() => ({
      dividers: [...document.querySelectorAll('[data-preview-part]')].filter((b) => /Starpsiena/i.test(b.textContent || '')).length,
      rails: [...document.querySelectorAll('[data-preview-part]')].filter((b) => /štanga/i.test(b.textContent || '')).length,
    }))()`)
    record('Four-door wardrobe has a partition behind the middle doors and a rail in each bay',
      partitions.dividers >= 1 && partitions.rails >= 2, JSON.stringify(partitions))

    // The rail height and depth are the shop's own numbers now, and the real
    // GTV F466 holder is ordered with three Ø3 × 8 mm CNC pilot holes per end.
    await client.evaluate(`document.querySelector('[data-catalog-open-row="wardrobe-oak"]')?.click()`)
    await sleep(2200)
    const railSet = await client.evaluate(`(() => {
      const set = (selector, value) => {
        const input = document.querySelector(selector)
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      }
      return set('[data-rail-height]', '1000') && set('[data-rail-depth]', '200')
    })()`)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2000)
    const railOrder = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-hardware-list] tbody tr')].map((row) => [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim()))
      const holder = rows.find((cells) => cells.some((cell) => /F466/.test(cell))) || []
      return {
        hint: Boolean(document.querySelector('[data-rail-hint]')),
        line: holder.join(' | '),
        quantity: holder.length ? holder[holder.length - 1] : '',
      }
    })()`)
    // A 1200 mm wardrobe is split by its middle side, so two rods hang and
    // each rod takes two F466 flanges.
    record('The rail height and depth are adjustable and the GTV F466 is ordered',
      railSet && railOrder.hint && /GTV/.test(railOrder.line) && /F466/.test(railOrder.line) && railOrder.quantity === '4',
      railOrder.line)

    // Every hardware row shows what the model looks like: the shop's own photo
    // when it has one, the drawing of the fitting type otherwise.
    const pictures = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-hardware-list] tbody tr')]
      const cells = rows.map((row) => row.querySelector('[data-hardware-picture]'))
      return {
        rows: rows.length,
        pictures: cells.filter(Boolean).length,
        drawn: cells.filter((cell) => cell && cell.querySelector('svg, img')).length,
      }
    })()`)
    record('Each hardware row carries a picture of its model',
      pictures.rows > 3 && pictures.pictures === pictures.rows && pictures.drawn === pictures.rows,
      `${pictures.drawn}/${pictures.rows} drawn`)
    const railPilots = JSON.parse(await client.evaluate(`document.querySelector('[data-part-editor]')?.dataset.featureList || '[]'`))
      .filter((feature) => feature.kind === 'railHolderHole')
    const mean = (values) => values.reduce((sum, value) => sum + Number(value), 0) / Math.max(1, values.length)
    record('The CNC drills three Ø3 × 8 mm holder pilot holes at the requested rail height and depth',
      railPilots.length === 3
        && railPilots.every((feature) => Number(feature.diameter) === 3 && Number(feature.depth) === 8)
        // 2200 mm tall unit on an 80 mm plinth: the panel y counts down from its
        // top edge, so a 1000 mm rail centre sits 2120 - 1000 mm down.
        && Math.abs(mean(railPilots.map((feature) => feature.y)) - (2200 - 80 - 1000)) < 1
        && Math.abs(mean(railPilots.map((feature) => feature.x)) - 200) < 1,
      `${railPilots.length} holes · ${railPilots.map((feature) => `x${feature.x}/y${feature.y}`).join(' ')}`)

    // A second rod under the first one, and the bay it hangs in. The bill then
    // orders twice the tubes and twice the flanges.
    await client.evaluate(`document.querySelector('[data-catalog-open-row="wardrobe-oak"]')?.click()`)
    await sleep(2200)
    const railRows = await client.evaluate(`(() => {
      const select = document.querySelector('[data-rail-rows]')
      if (!select) return { ok: false }
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, '2')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true }
    })()`)
    await sleep(900)
    const railBays = await client.evaluate(`(() => ({
      bays: document.querySelectorAll('[data-rail-bay]:not([data-rail-bay="all"])').length,
      second: Boolean(document.querySelector('[data-rail-second-height]')),
    }))()`)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2000)
    const twoRowBill = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-hardware-list] tbody tr')].map((row) => [...row.querySelectorAll('td')].map((cell) => cell.innerText.trim()))
      const holder = rows.find((cells) => cells.some((cell) => /F466/.test(cell))) || []
      return { line: holder.join(' | '), quantity: holder.length ? holder[holder.length - 1] : '' }
    })()`)
    record('A second rod row hangs in each bay of a split wardrobe',
      railRows.ok && railBays.bays === 2 && railBays.second && twoRowBill.quantity === '8',
      `${railBays.bays} bays · ${twoRowBill.line}`)

    // Open a catalogue model through its own section, then build it, so the
    // check exercises the same path a shop uses in the 202-model catalogue.
    const openCatalogModel = async (section, id) => {
      await client.evaluate(`(() => {
        const select = document.querySelector('[data-catalog-section]')
        if (!select) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, ${JSON.stringify(section)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(700)
      const opened = await client.evaluate(`(() => {
        const button = document.querySelector('[data-catalog-open-row="${id}"]')
        if (!button) return false
        button.click()
        return true
      })()`)
      await sleep(1300)
      const created = await client.evaluate(`(() => {
        const button = document.querySelector('[data-project-create]')
        if (!button) return false
        button.click()
        return true
      })()`)
      await sleep(2200)
      return opened && created
    }

    // The dimension panel is opt-in, so a check that reads its sections opens
    // it first; the toggle is the same button a machinist clicks.
    const showDimensionPanel = async () => {
      await client.evaluate(`(() => {
        const button = document.querySelector('[data-preview-dimensions]')
        if (!button) return false
        if (button.getAttribute('data-preview-dimensions-active') !== 'true') button.click()
        return true
      })()`)
      await sleep(700)
    }

    // Drawer pulls: the 1400 mm chest has four full-width drawers, and every
    // pull must be horizontal and centred on its own front.
    const chestOpened = await openCatalogModel('bedroom', 'dresser')
    await showDimensionPanel()
    const chestHandles = await client.evaluate(`(() => {
      const section = document.querySelector('[data-dimension-section="handles"]')
      if (!section) return { ok: false }
      const first = section.querySelector('[data-handle-orientation]')
      return {
        ok: true,
        count: Number(section.getAttribute('data-handle-count')),
        drawers: Number(section.getAttribute('data-handle-drawers')),
        vertical: Number(section.getAttribute('data-handle-vertical')),
        orientation: first?.getAttribute('data-handle-orientation') || '',
        isDrawer: first?.getAttribute('data-handle-drawer') || '',
      }
    })()`)
    record('Every drawer of the chest pulls horizontally and centred',
      chestOpened && chestHandles.ok && chestHandles.count === 4 && chestHandles.drawers === 4
        && chestHandles.vertical === 0 && chestHandles.orientation === 'horizontal'
        && chestHandles.isDrawer === 'true',
      JSON.stringify(chestHandles))

    // A sliding cabinet runs its leaves inside the carcass on grooved guides:
    // no hinge cups, a vertical recessed pull on every leaf, and the 3 m Häfele
    // guide on the bill. No rail or fixator block may show on the closed front.
    const slidingOpened = await openCatalogModel('wardrobes', 'sliding-door-cabinet')
    await showDimensionPanel()
    const slidingLook = await client.evaluate(`(() => {
      const handles = document.querySelector('[data-dimension-section="handles"]')
      const hinges = document.querySelector('[data-dimension-section="hinges"]')
      const bill = document.querySelector('[data-hardware-list]')?.innerText || ''
      const note = document.querySelector('[data-sliding-handle-note]')?.innerText || ''
      const chips = [...document.querySelectorAll('[data-furniture-inspect] [data-preview-part]')]
        .map((chip) => chip.textContent || '')
      return {
        count: Number(handles?.getAttribute('data-handle-count')),
        vertical: Number(handles?.getAttribute('data-handle-vertical')),
        orientation: handles?.querySelector('[data-handle-orientation]')?.getAttribute('data-handle-orientation') || '',
        hinges: Number((hinges?.innerText || '').match(/\\((\\d+)\\)/)?.[1] ?? -1),
        guide: /404\\.14\\.31x/.test(bill),
        note,
        rails: chips.filter((text) => /Bīdāmo durvju (vadotne|augšējais|apakšējais)/.test(text)).length,
      }
    })()`)
    record('Sliding leaves carry vertical recessed pulls and no hinge cups',
      slidingOpened && slidingLook.count >= 2 && slidingLook.vertical === slidingLook.count
        && slidingLook.orientation === 'vertical' && slidingLook.hinges === 0
        && slidingLook.guide && slidingLook.note.length > 10 && slidingLook.rails === 0,
      JSON.stringify(slidingLook))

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
