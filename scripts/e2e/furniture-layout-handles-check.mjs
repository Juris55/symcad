import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

/**
 * End-to-end check of the exact shelf/divider layout and the reachable handle
 * controls: a tall wardrobe gets a shelf at an exact height, left edge and
 * width, a partition at an exact X (and loses it again), a vertical bar at a
 * requested height above the unit bottom and a shaped recessed finger pull.
 * The checks read the same data-* hooks the shop's form exposes and the part
 * editor's own feature list, so a control that is present but not wired fails.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12600 + (process.pid % 300))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const main = async () => {
  const { child, client } = await launch(port, 'furniture-layout-handles')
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

    // Collects any renderer error from now on, so a broken control is caught.
    await client.evaluate(`(() => {
      window.__layoutErrors = []
      const push = (value) => { const text = String(value).replace(/\\s+/g, ' ').slice(0, 300); window.__layoutErrors.push(text) }
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
      return true
    })()`)
    const readErrors = async () => client.evaluate(`(() => (window.__layoutErrors || []).slice())()`)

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

    const waitForInspect = (label) => waitFor(
      async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0,
      label,
      30000,
    )

    const create = async (label) => {
      await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
      await waitForInspect(label)
      await sleep(700)
    }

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
        await new Promise((resolve) => setTimeout(resolve, 120))
        const card = document.querySelector('[data-part-editor]')
        const [x, y] = (card?.dataset.partAssembly || '0,0,0').split(',').map(Number)
        const [width, height] = (card?.dataset.partSize || '0,0,0').split(',').map(Number)
        results.push({
          code: entry.value, x, y, width, height,
          features: JSON.parse(card?.dataset.featureList || '[]'),
        })
      }
      return results
    })()`)

    // ── A tall wardrobe opens the layout card seeded from its own boards ─────
    const kindSet = await setControl('[data-project-kind]', 'wardrobe')
    await sleep(800)
    const wardrobe = await client.evaluate(`(() => ({
      height: document.querySelector('[data-project-height] input')?.value || '',
      layout: Boolean(document.querySelector('[data-project-layout]')),
      rows: document.querySelectorAll('[data-shelf-row]').length,
      dividerRows: document.querySelectorAll('[data-divider-row]').length,
      dividerEmpty: Boolean(document.querySelector('[data-divider-empty]')),
      rail: Boolean(document.querySelector('[data-rail-rows]')),
    }))()`)
    // A 1200 mm wardrobe carries a rail instead of shelves, and the wide board
    // takes the workshop's middle side, so the form opens on one partition.
    record('Tall wardrobe shows its middle side and rail on the layout card',
      kindSet && wardrobe.height === '2200' && wardrobe.layout
        && wardrobe.rows === 0 && wardrobe.dividerRows === 1 && !wardrobe.dividerEmpty
        && wardrobe.rail,
      JSON.stringify(wardrobe))

    // ── Shelf at Y=500, X=60, width 300 ─────────────────────────────────────
    const shelfAdded = await client.evaluate(`(() => { const button = document.querySelector('[data-shelf-add]'); button?.click(); return Boolean(button) })()`)
    await sleep(500)
    const setLastShelf = (field, value) => client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-shelf-row]')]
      const input = rows[rows.length - 1]?.querySelector('[data-shelf-${field}]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(String(value))})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    const shelfYSet = await setLastShelf('y', '500')
    await sleep(300)
    const shelfXSet = await setLastShelf('x', '60')
    await sleep(300)
    const shelfWidthSet = await setLastShelf('width', '300')
    await sleep(400)
    const shelfRow = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-shelf-row]')]
      const row = rows[rows.length - 1]
      return row ? {
        y: row.querySelector('[data-shelf-y]')?.value,
        x: row.querySelector('[data-shelf-x]')?.value,
        width: row.querySelector('[data-shelf-width]')?.value,
      } : null
    })()`)
    record('Shelf row takes the requested height, left edge and width',
      shelfAdded && shelfYSet && shelfXSet && shelfWidthSet
        && shelfRow && shelfRow.y === '500' && shelfRow.x === '60' && shelfRow.width === '300',
      JSON.stringify(shelfRow))

    await create('wardrobe with shelf')
    const shelves = await partsOfRole('shelf')
    const shelfAt = shelves.find((part) => Math.abs(part.y - 500) < 2 && Math.abs(part.x - 60) < 2)
    record('The shelf is built at Y 500 and X 60',
      Boolean(shelfAt) && Math.abs(shelfAt.width - 300) < 2,
      shelfAt ? `shelf ${shelfAt.code} @ X ${shelfAt.x} Y ${shelfAt.y} W ${shelfAt.width}` : `shelves: ${JSON.stringify(shelves.map((part) => ({ x: part.x, y: part.y, w: part.width })))}`)

    // ── Partition at X=300, then remove it again ────────────────────────────
    const dividerAdded = await client.evaluate(`(() => { const button = document.querySelector('[data-divider-add]'); button?.click(); return Boolean(button) })()`)
    await sleep(500)
    const dividerXSet = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-divider-row]')]
      const input = rows[rows.length - 1]?.querySelector('[data-divider-x]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, '300')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(400)
    await create('wardrobe with partition')
    const dividers = await partsOfRole('divider')
    const dividerAt = dividers.find((part) => Math.abs(part.x - 300) < 2)
    record('The partition is built at X 300',
      dividerAdded && dividerXSet && Boolean(dividerAt),
      dividerAt ? `divider ${dividerAt.code} @ X ${dividerAt.x}` : `dividers: ${JSON.stringify(dividers.map((part) => part.x))}`)

    // The card is seeded with the boards the piece already has, so the row the
    // shop added is the one to take out: find it by its measured X.
    const dividerRemoved = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-divider-row]')]
      const row = rows.find((candidate) => Number(candidate.querySelector('[data-divider-x]')?.value) === 300)
      const button = row?.querySelector('[data-divider-remove]')
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(600)
    const dividerCardEmpty = await client.evaluate(`Boolean(document.querySelector('[data-divider-empty]'))`)
    await create('wardrobe without partition')
    const afterRemove = await partsOfRole('divider')
    record('The partition at X 300 can be removed again',
      dividerRemoved && !afterRemove.some((part) => Math.abs(part.x - 300) < 2),
      `${afterRemove.length} dividers left · ${afterRemove.map((part) => Math.round(part.x)).join(',')} · empty card ${dividerCardEmpty}`)

    // ── A long bar, vertical, lower hole 1000 mm above the unit bottom ──────
    const modelOptions = await client.evaluate(`[...(document.querySelector('[data-handle-model]')?.options || [])].map((option) => option.value)`)
    record('The long surface handle families are selectable',
      ['hafele-boros-xl', 'gtv-g1-xl', 'gtv-b311-xl'].every((id) => modelOptions.includes(id)),
      modelOptions.filter((id) => /xl/.test(id)).join(','))
    const modelSet = await setControl('[data-handle-model]', 'hafele-boros-xl')
    await sleep(400)
    const orientationSet = await setControl('[data-handle-orientation]', 'vertical')
    await sleep(300)
    const offsetSet = await setControl('[data-handle-offset]', '1000')
    await sleep(400)
    await create('wardrobe with vertical bar')
    const doors = await partsOfRole('doorLeft')
    const door = doors[0]
    const holes = (door?.features ?? []).filter((feature) => feature.kind === 'handleHole')
    const sortedHoles = holes.slice().sort((first, second) => second.y - first.y)
    const lowerHoleHeight = door && sortedHoles[0] ? door.y + door.height - sortedHoles[0].y : NaN
    const holeSpacing = sortedHoles.length === 2 ? sortedHoles[0].y - sortedHoles[1].y : NaN
    record('The vertical bar lower hole sits 1000 mm above the unit bottom',
      modelSet && orientationSet && offsetSet && holes.length === 2
        && Math.abs(lowerHoleHeight - 1000) < 5 && Math.abs(holeSpacing - 480) < 1
        && Math.abs(sortedHoles[0].x - sortedHoles[1].x) < 0.01,
      door ? `${holes.length} holes · lower abs ${Math.round(lowerHoleHeight)} · spacing ${Math.round(holeSpacing)}` : 'no door part')

    // ── The same bar moved to a measured distance from a chosen edge ────────
    // A shop measures from the door side it prefers, and this is the control
    // the reported piece was missing. The distance is to the near edge of the
    // bar, so a vertical bar's axis stands exactly that far in.
    const sideSet = await setControl('[data-handle-side]', 'left')
    const sideOffsetSet = await setControl('[data-handle-side-offset]', '150')
    await sleep(400)
    await create('wardrobe with left-edge bar')
    const leftDoor = (await partsOfRole('doorLeft'))[0]
    const leftHoles = (leftDoor?.features ?? []).filter((feature) => feature.kind === 'handleHole')
    const leftX = leftHoles.length ? Math.min(...leftHoles.map((hole) => hole.x)) : NaN
    record('The bar stands 150 mm from the chosen left door side',
      sideSet && sideOffsetSet && Boolean(leftDoor) && leftHoles.length === 2 && Math.abs(leftX - 150) < 1,
      leftDoor ? `x ${Math.round(leftX)} of ${Math.round(leftDoor.width)}` : 'no door part')

    const sideRightSet = await setControl('[data-handle-side]', 'right')
    await sleep(400)
    await create('wardrobe with right-edge bar')
    const rightDoor = (await partsOfRole('doorRight'))[0]
    const rightHoles = (rightDoor?.features ?? []).filter((feature) => feature.kind === 'handleHole')
    const rightX = rightHoles.length ? Math.max(...rightHoles.map((hole) => hole.x)) : NaN
    record('The bar stands 150 mm from the chosen right door side',
      sideRightSet && Boolean(rightDoor) && rightHoles.length === 2
        && Math.abs(rightX - (rightDoor.width - 150)) < 1,
      rightDoor ? `x ${Math.round(rightX)} of ${Math.round(rightDoor.width)}` : 'no door part')
    // Back to the automatic opening edge for the recessed checks below.
    await setControl('[data-handle-side]', 'auto')
    await setControl('[data-handle-side-offset]', '0')
    await sleep(300)

    // ── Shaped recessed pocket, lower edge 900 mm above the unit bottom ─────
    const recessedSet = await setControl('[data-handle-type]', 'recessed')
    await sleep(600)
    const shapeSet = await setControl('[data-recessed-shape]', 'round')
    const widthSet = await setControl('[data-recessed-width]', '120')
    const heightSet = await setControl('[data-recessed-height]', '60')
    const depthSet = await setControl('[data-recessed-depth]', '12')
    const radiusSet = await setControl('[data-recessed-radius]', '10')
    const pocketOffsetSet = await setControl('[data-handle-offset]', '900')
    await sleep(400)
    await create('wardrobe with round recessed pull')
    const roundDoors = await partsOfRole('doorLeft')
    const roundDoor = roundDoors[0]
    const roundPocket = (roundDoor?.features ?? []).find((feature) => feature.kind === 'pocket')
    const roundLowerEdge = roundDoor && roundPocket ? roundDoor.y + roundDoor.height - (roundPocket.y + roundPocket.width) : NaN
    record('The round recessed pocket keeps its size, depth, radius and lower edge',
      recessedSet && shapeSet && widthSet && heightSet && depthSet && radiusSet && pocketOffsetSet
        && Boolean(roundPocket)
        && Math.abs(roundPocket.length - 120) < 1 && Math.abs(roundPocket.width - 60) < 1
        && Math.abs(roundPocket.depth - 12) < 0.01 && roundPocket.shape === 'round' && Math.abs(roundPocket.radius - 10) < 0.01
        && Math.abs(roundLowerEdge - 900) < 5,
      roundPocket ? `pocket ${roundPocket.length}×${roundPocket.width}×${roundPocket.depth} · shape ${roundPocket.shape} · R ${roundPocket.radius} · lower abs ${Math.round(roundLowerEdge)}` : 'no pocket')

    const ovalSet = await setControl('[data-recessed-shape]', 'oval')
    await sleep(400)
    await create('wardrobe with oval recessed pull')
    const ovalDoors = await partsOfRole('doorLeft')
    const ovalPocket = (ovalDoors[0]?.features ?? []).find((feature) => feature.kind === 'pocket')
    record('The recessed pocket can be an oval',
      ovalSet && Boolean(ovalPocket) && ovalPocket.shape === 'oval' && Math.abs(ovalPocket.length - 120) < 1,
      ovalPocket ? `shape ${ovalPocket.shape} · ${ovalPocket.length}×${ovalPocket.width}` : 'no pocket')

    // ── The piece and its parts still build, with no renderer errors ────────
    const built = await client.evaluate(`(() => ({
      parts: document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length,
      selected: document.querySelector('[data-part-editor]')?.dataset.partSelected || '',
    }))()`)
    record('The piece and its bill of parts still build', built.parts > 10 && Boolean(built.selected), JSON.stringify(built))
    const errors = await readErrors()
    record('No renderer errors while editing the layout and the handles', errors.length === 0, errors.slice(0, 3).join(' | '))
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
