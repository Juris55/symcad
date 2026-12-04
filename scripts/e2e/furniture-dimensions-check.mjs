import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

/**
 * End-to-end check of the dimension overlay in the 3D furniture review.
 *
 * A wardrobe is created, "Izmēri" is switched on, and the check reads the same
 * data-* hooks the shop uses: the screen-space callouts (anchors, leader lines,
 * label boxes), the category filters, the panel sections, the editable overall
 * size, the shelf/divider/rail/handle/hinge numbers and the complete part table.
 * It proves that no two label boxes overlap in the DOM, that every box stays
 * inside the canvas and in its own margin column, that the category filters
 * change what is drawn, and that the canvas grows to make room. It then edits a
 * shelf height, the rail height and depth, a bar handle offset, a hinge cup
 * distance and a cup edge distance, and verifies the rebuilt part and its
 * joinery features really moved. Finally it switches the overlay off and checks
 * that the panel, the callouts and the extra canvas height disappear without a
 * renderer error.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12700 + (process.pid % 300))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const main = async () => {
  const { child, client } = await launch(port, 'furniture-dimensions')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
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

    // Collects every renderer error from now on, so a broken control fails.
    await client.evaluate(`(() => {
      window.__dimensionErrors = []
      const push = (value) => { const text = String(value).replace(/\\s+/g, ' ').slice(0, 300); window.__dimensionErrors.push(text) }
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
      return true
    })()`)
    const readErrors = async () => client.evaluate(`(() => (window.__dimensionErrors || []).slice())()`)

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

    /** Every part of one role, read one by one through the part editor. */
    const partsOfRole = (role) => client.evaluate(`(async () => {
      const select = document.querySelector('[data-part-editor] [data-part-select]')
      if (!select) return []
      const entries = [...select.options].map((option) => ({ value: option.value, role: option.dataset.partRole || '' }))
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      const results = []
      for (const entry of entries.filter((candidate) => candidate.role === ${JSON.stringify(role)})) {
        const control = document.querySelector('[data-part-editor] [data-part-select]')
        if (!control) break
        setter.call(control, entry.value)
        control.dispatchEvent(new Event('change', { bubbles: true }))
        await new Promise((resolve) => setTimeout(resolve, 140))
        const card = document.querySelector('[data-part-editor]')
        const [x, y] = (card?.dataset.partAssembly || '0,0,0').split(',').map(Number)
        const [width, height, thickness] = (card?.dataset.partSize || '0,0,0').split(',').map(Number)
        results.push({
          code: entry.value, x, y, width, height, thickness,
          features: JSON.parse(card?.dataset.featureList || '[]'),
        })
      }
      return results
    })()`)

    // ── A wardrobe is created and the overlay switched on ───────────────────
    const kindSet = await setControl('[data-project-kind]', 'wardrobe')
    await sleep(800)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, '3D look', 30000)
    await sleep(700)
    record('Wardrobe created for the dimension check', kindSet, '')
    const toggle = await client.evaluate(`(() => {
      const button = document.querySelector('[data-furniture-inspect] [data-preview-dimensions]')
      button?.click()
      return Boolean(button)
    })()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-dimension-label]').length`)) > 10, 'dimension labels', 20000)
    await sleep(600)

    const overlay = await client.evaluate(`(() => {
      const inspect = document.querySelector('[data-furniture-inspect]')
      const panel = document.querySelector('[data-preview-dimension-panel]')
      const sections = panel ? [...panel.querySelectorAll('[data-dimension-section]')].map((section) => section.dataset.dimensionSection) : []
      const read = (selector) => document.querySelector(selector)?.value ?? document.querySelector(selector)?.textContent ?? ''
      const canvas = document.querySelector('[data-preview-canvas]')
      return {
        on: inspect?.dataset.previewDimensionsOn || '',
        labels: document.querySelectorAll('[data-dimension-label]').length,
        canvasLabels: document.querySelectorAll('[data-preview-canvas] [data-dimension-label]').length,
        panel: Boolean(panel),
        sections,
        overall: {
          width: read('[data-dimension-overall-width]'),
          height: read('[data-dimension-overall-height]'),
          depth: read('[data-dimension-overall-depth]'),
        },
        shelfRows: panel ? panel.querySelectorAll('[data-dimension-shelf-row]').length : 0,
        dividerRows: panel ? panel.querySelectorAll('[data-dimension-divider-row]').length : 0,
        rail: Boolean(document.querySelector('[data-dimension-rail-height]')) && Boolean(document.querySelector('[data-dimension-rail-depth]')),
        handleOffset: Boolean(document.querySelector('[data-dimension-handle-offset]')),
        hingeRows: panel ? panel.querySelectorAll('[data-dimension-hinge-row]').length : 0,
        partRows: panel ? panel.querySelectorAll('[data-dimension-part-row]').length : 0,
        partOptions: document.querySelectorAll('[data-part-editor] [data-part-select] option').length,
        groups: [...new Set([...document.querySelectorAll('[data-dimension-label]')].map((label) => label.dataset.dimensionLabel))].sort(),
        canvasHeight: canvas ? canvas.getBoundingClientRect().height : 0,
      }
    })()`)
    record('The dimension toggle switches the overlay on',
      toggle && overlay.on === 'true' && overlay.labels > 8 && overlay.canvasLabels === overlay.labels,
      `on=${overlay.on} · ${overlay.labels} labels (${overlay.canvasLabels} on the canvas)`)
    record('The dimension panel has every section',
      overlay.panel && ['overall', 'plinth', 'shelves', 'dividers', 'rail', 'handles', 'hinges', 'parts'].every((section) => overlay.sections.includes(section)),
      overlay.sections.join(','))
    record('The overall size and every fitting row are shown',
      overlay.overall.width === '1200' && overlay.overall.height === '2200' && overlay.overall.depth === '580'
        && overlay.shelfRows === 4 && overlay.rail && overlay.handleOffset && overlay.hingeRows === 8,
      `${overlay.overall.width}×${overlay.overall.height}×${overlay.overall.depth} · ${overlay.shelfRows} shelves · ${overlay.hingeRows} hinges`)
    record('The readable default categories are drawn (hinges and parts stay off)',
      ['overall', 'shelf', 'handle', 'rail', 'plinth', 'legs'].every((group) => overlay.groups.includes(group))
        && !overlay.groups.includes('hinge') && !overlay.groups.includes('part'),
      overlay.groups.join(','))
    record('The part table lists every part of the bill',
      overlay.partRows > 10 && overlay.partRows === overlay.partOptions,
      `${overlay.partRows} rows · ${overlay.partOptions} parts`)

    // ── The callouts sit in the two margins, overlap nothing, stay on canvas ─
    const callouts = await client.evaluate(`(() => {
      const rectOf = (element) => { const box = element.getBoundingClientRect(); return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height } }
      const canvas = document.querySelector('[data-preview-canvas]')
      if (!canvas) return { ok: false, reason: 'no canvas' }
      // elementFromPoint only sees the visible viewport, so bring the canvas in.
      canvas.scrollIntoView({ block: 'center' })
      const canvasRect = rectOf(canvas)
      const labels = [...document.querySelectorAll('[data-dimension-label]')]
      const boxes = labels.map((label) => ({
        id: label.dataset.dimensionLabelId,
        group: label.dataset.dimensionLabel,
        side: label.dataset.dimensionSide,
        rect: rectOf(label.querySelector('[data-dimension-label-box]')),
      }))
      const overlaps = []
      for (let first = 0; first < boxes.length; first += 1) {
        for (let second = first + 1; second < boxes.length; second += 1) {
          const a = boxes[first].rect
          const b = boxes[second].rect
          const apart = a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5
          if (!apart) overlaps.push(boxes[first].id + '/' + boxes[second].id)
        }
      }
      const outside = boxes.filter((box) => (
        box.rect.left < canvasRect.left - 1 || box.rect.right > canvasRect.right + 1
        || box.rect.top < canvasRect.top - 1 || box.rect.bottom > canvasRect.bottom + 1
      )).map((box) => box.id)
      const centre = canvasRect.left + canvasRect.width / 2
      const misSide = boxes.filter((box) => (
        box.side === 'left' ? box.rect.right > centre + 1 : box.rect.left < centre - 1
      )).map((box) => box.id)
      const overlay = document.querySelector('[data-dimension-overlay]')
      const hit = document.elementFromPoint(canvasRect.left + canvasRect.width / 2, canvasRect.top + canvasRect.height / 2)
      return {
        ok: true,
        count: boxes.length,
        overlaps: overlaps.slice(0, 5),
        outside: outside.slice(0, 5),
        misSide: misSide.slice(0, 5),
        anchors: document.querySelectorAll('[data-dimension-anchor]').length,
        leaders: document.querySelectorAll('[data-dimension-leader]').length,
        pointerEvents: overlay ? getComputedStyle(overlay).pointerEvents : '',
        hitCanvas: Boolean(hit && hit.tagName === 'CANVAS'),
        sides: [...new Set(boxes.map((box) => box.side))].sort(),
      }
    })()`)
    record('No two dimension labels overlap in the DOM',
      callouts.ok && callouts.count > 8 && callouts.overlaps.length === 0,
      `${callouts.count} boxes · overlaps ${callouts.overlaps.join(',') || '—'}`)
    record('Every callout stays inside the canvas and in its own side margin',
      callouts.ok && callouts.outside.length === 0 && callouts.misSide.length === 0
        && callouts.sides.includes('left') && callouts.sides.includes('right'),
      `sides ${callouts.sides.join(',')} · outside ${callouts.outside.join(',') || '—'} · mis-side ${callouts.misSide.join(',') || '—'}`)
    record('Each label has its anchor dot and leader line',
      callouts.ok && callouts.anchors === callouts.count && callouts.leaders === callouts.count,
      `${callouts.anchors} anchors · ${callouts.leaders} leaders · ${callouts.count} labels`)
    record('The overlay lets orbit and part picks through',
      callouts.ok && callouts.pointerEvents === 'none' && callouts.hitCanvas,
      `pointer-events=${callouts.pointerEvents} · hit=${callouts.hitCanvas}`)

    // ── Category filters and the taller canvas ──────────────────────────────
    const filters = await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[data-dimension-group]')]
      return {
        count: buttons.length,
        groups: buttons.map((button) => button.dataset.dimensionGroup),
        pressed: Object.fromEntries(buttons.map((button) => [button.dataset.dimensionGroup, button.getAttribute('aria-pressed')])),
        all: Boolean(document.querySelector('[data-dimension-groups-all]')),
        none: Boolean(document.querySelector('[data-dimension-groups-none]')),
      }
    })()`)
    record('The category filters exist and start on the readable defaults',
      filters.count === 9
        && ['overall', 'shelf', 'divider', 'handle', 'rail', 'plinth', 'legs'].every((group) => filters.pressed[group] === 'true')
        && filters.pressed.hinge === 'false' && filters.pressed.part === 'false'
        && filters.all && filters.none,
      `${filters.count} groups · ${Object.entries(filters.pressed).filter(([, value]) => value === 'true').map(([group]) => group).join(',')}`)
    record('Dimensions grow the preview and offer a larger view',
      overlay.canvasHeight >= 500 && Boolean(await client.evaluate(`Boolean(document.querySelector('[data-preview-dimensions-size]'))`)),
      `${Math.round(overlay.canvasHeight)} px canvas`)

    const labelCount = async () => client.evaluate(`document.querySelectorAll('[data-dimension-label]').length`)
    const hiddenNote = async () => client.evaluate(`(() => {
      const note = document.querySelector('[data-dimension-hidden-note]')
      return note ? { text: note.textContent || '', count: Number(note.dataset.dimensionHiddenCount || 0) } : null
    })()`)

    const beforeHinges = await labelCount()
    await client.evaluate(`document.querySelector('[data-dimension-group="hinge"]')?.click()`)
    await sleep(500)
    const afterHinges = await labelCount()
    record('Turning the hinge category on adds its labels',
      afterHinges > beforeHinges,
      `${beforeHinges} → ${afterHinges} labels`)

    await client.evaluate(`document.querySelector('[data-dimension-group="part"]')?.click()`)
    await sleep(600)
    const afterParts = await labelCount()
    record('Turning the parts category on adds panel labels too',
      afterParts > afterHinges,
      `${afterHinges} → ${afterParts} labels`)

    await client.evaluate(`document.querySelector('[data-dimension-groups-none]')?.click()`)
    await sleep(500)
    const noneCount = await labelCount()
    record('The "none" shortcut clears every 3D callout without hiding the panel',
      noneCount === 0 && Boolean(await client.evaluate(`Boolean(document.querySelector('[data-preview-dimension-panel]'))`)),
      `${noneCount} labels`)

    await client.evaluate(`document.querySelector('[data-dimension-groups-all]')?.click()`)
    await sleep(700)
    const allCount = await labelCount()
    const allNote = await hiddenNote()
    record('The "all" shortcut draws every callout that fits and reports any it had to hide',
      allCount > 8 && (allNote
        ? allNote.count > 0 && allNote.text.includes(String(allNote.count))
        : allCount >= afterParts),
      `${allCount} labels · note "${allNote ? allNote.text : '—'}"`)

    // Back to the readable defaults: everything except hinges and parts.
    await client.evaluate(`document.querySelector('[data-dimension-group="hinge"]')?.click()`)
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-dimension-group="part"]')?.click()`)
    await sleep(500)
    const restored = await client.evaluate(`(() => ({
      labels: document.querySelectorAll('[data-dimension-label]').length,
      hidden: Boolean(document.querySelector('[data-dimension-hidden-note]')),
      hinge: document.querySelector('[data-dimension-group="hinge"]')?.getAttribute('aria-pressed') || '',
      part: document.querySelector('[data-dimension-group="part"]')?.getAttribute('aria-pressed') || '',
    }))()`)
    record('Switching the dense categories off returns to the clean default view',
      restored.labels > 8 && !restored.hidden && restored.hinge === 'false' && restored.part === 'false',
      `${restored.labels} labels · hinge=${restored.hinge} · part=${restored.part}`)


    // ── Shelf Y edited in the panel rebuilds the shelf at that height ───────
    const shelfSet = await setControl('[data-dimension-shelf-y-0]', '400')
    await sleep(900)
    const shelfPanel = await client.evaluate(`(() => ({
      y: document.querySelector('[data-dimension-shelf-y-0]')?.value || '',
      rows: document.querySelectorAll('[data-dimension-shelf-row]').length,
    }))()`)
    const shelves = await partsOfRole('shelf')
    const shelfAt400 = shelves.find((part) => Math.abs(part.y - 400) < 2)
    record('A shelf height typed in the overlay moves the built shelf to Y 400',
      shelfSet && shelfPanel.y === '400' && Boolean(shelfAt400),
      `panel ${shelfPanel.y} · ${shelfAt400 ? `${shelfAt400.code} @ Y ${shelfAt400.y}` : `shelves ${JSON.stringify(shelves.map((part) => part.y))}`}`)

    // ── Rail height and depth ───────────────────────────────────────────────
    const railHeightSet = await setControl('[data-dimension-rail-height]', '1200')
    await sleep(800)
    const railDepthSet = await setControl('[data-dimension-rail-depth]', '220')
    await sleep(900)
    const railPanel = await client.evaluate(`(() => ({
      height: document.querySelector('[data-dimension-rail-height]')?.value || '',
      depth: document.querySelector('[data-dimension-rail-depth]')?.value || '',
    }))()`)
    const sides = await partsOfRole('sideLeft')
    const pilots = (sides[0]?.features ?? []).filter((feature) => feature.kind === 'railHolderHole')
    const mean = (values) => values.reduce((sum, value) => sum + Number(value), 0) / Math.max(1, values.length)
    // 2200 mm unit on an 80 mm plinth: a 1200 mm rail centre is 2120 - 1200
    // below the side panel's top edge, and the depth is the hole row in X.
    record('The rail height and depth typed in the overlay drive the CNC pilot holes',
      railHeightSet && railDepthSet && railPanel.height === '1200' && railPanel.depth === '220'
        && pilots.length === 3
        && Math.abs(mean(pilots.map((feature) => feature.y)) - (2200 - 80 - 1200)) < 2
        && Math.abs(mean(pilots.map((feature) => feature.x)) - 220) < 2,
      `${pilots.length} holes · panel ${railPanel.height}/${railPanel.depth} · ${pilots.map((feature) => `x${feature.x}/y${feature.y}`).join(' ')}`)

    // ── Bar handle offset ───────────────────────────────────────────────────
    const handleSet = await setControl('[data-dimension-handle-offset]', '600')
    await sleep(900)
    const handlePanel = await client.evaluate(`document.querySelector('[data-dimension-handle-offset]')?.value || ''`)
    const doors = await partsOfRole('doorLeft')
    const door = doors[0]
    const holes = (door?.features ?? []).filter((feature) => feature.kind === 'handleHole')
    const lowerHole = door && holes.length ? door.y + door.height - Math.max(...holes.map((feature) => feature.y)) : NaN
    record('The handle offset typed in the overlay moves the drilled bar holes to 600 mm',
      handleSet && handlePanel === '600' && holes.length === 2 && Math.abs(lowerHole - 600) < 2,
      `${holes.length} holes · lower ${Math.round(lowerHole)} · panel ${handlePanel}`)

    // ── Hinge cup distance from the bottom and from the door edge ───────────
    const hingeSet = await setControl('[data-dimension-hinge-bottom-0]', '500')
    await sleep(900)
    const hingePanel = await client.evaluate(`document.querySelector('[data-dimension-hinge-bottom-0]')?.value || ''`)
    const hingeDoors = await partsOfRole('doorLeft')
    const hingeDoor = hingeDoors[0]
    const cups = (hingeDoor?.features ?? []).filter((feature) => feature.kind === 'hingeCup')
    const cupBottom = hingeDoor && cups.length ? hingeDoor.y + hingeDoor.height - cups[0].y : NaN
    record('The hinge cup distance typed in the overlay moves the cup to 500 mm',
      hingeSet && hingePanel === '500' && cups.length > 0 && Math.abs(cupBottom - 500) < 2,
      `${cups.length} cups · first ${Math.round(cupBottom)} · panel ${hingePanel}`)

    const edgeSet = await setControl('[data-dimension-hinge-edge-0]', '24')
    await sleep(900)
    const edgePanel = await client.evaluate(`document.querySelector('[data-dimension-hinge-edge-0]')?.value || ''`)
    const edgeDoors = await partsOfRole('doorLeft')
    const edgeCups = (edgeDoors[0]?.features ?? []).filter((feature) => feature.kind === 'hingeCup')
    record('The hinge cup edge distance typed in the overlay moves the cup to 24 mm from the door edge',
      edgeSet && edgePanel === '24' && edgeCups.length > 0 && Math.abs(edgeCups[0].x - 24) < 0.6,
      `first cup x ${edgeCups[0] ? Math.round(edgeCups[0].x * 10) / 10 : '—'} · panel ${edgePanel}`)

    // ── Overlay off: panel and labels disappear again ───────────────────────
    await client.evaluate(`document.querySelector('[data-furniture-inspect] [data-preview-dimensions]')?.click()`)
    await sleep(700)
    const off = await client.evaluate(`(() => {
      const canvas = document.querySelector('[data-preview-canvas]')
      return {
        on: document.querySelector('[data-furniture-inspect]')?.dataset.previewDimensionsOn || '',
        labels: document.querySelectorAll('[data-dimension-label]').length,
        overlay: Boolean(document.querySelector('[data-dimension-overlay]')),
        panel: Boolean(document.querySelector('[data-preview-dimension-panel]')),
        groups: Boolean(document.querySelector('[data-dimension-groups]')),
        canvasHeight: canvas ? canvas.getBoundingClientRect().height : 0,
        parts: document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length,
      }
    })()`)
    record('Switching the overlay off removes the panel, callouts and the extra canvas height',
      off.on === 'false' && off.labels === 0 && !off.overlay && !off.panel && !off.groups
        && off.canvasHeight < 500 && off.parts > 10,
      `on=${off.on} · ${off.labels} labels · panel=${off.panel} · canvas=${Math.round(off.canvasHeight)} px · ${off.parts} parts`)

    const errors = await readErrors()
    record('No renderer errors while showing and editing every dimension', errors.length === 0, errors.slice(0, 3).join(' | '))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  const failed = checks.filter((check) => !check.ok)
  log(`${checks.length - failed.length}/${checks.length} checks passed`)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
