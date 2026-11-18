import { existsSync, writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log, fillDialog, waitDialog } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PART = 'C:/Users/daimo/Desktop/SymCad/.tmp/e2e/relief-part.symcad'
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const pressCtrl = (key) => client.evaluate(`(() => {
  document.activeElement && document.activeElement.blur && document.activeElement.blur()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, ctrlKey: true, bubbles: true }))
  return true
})()`)
const shot = async (file) => {
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(file, Buffer.from(image.data, 'base64'))
}

try {
  const one = await launch(9863, 'relief-look')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  // The native open dialog is slow and occasionally opens twice. The recent
  // entry uses document:open-path directly, so prefer it when the profile has
  // already opened this part.
  const recentInfo = await client.evaluate(`(() => {
    const items = [...document.querySelectorAll('.start-recent-item')]
    const item = items.find((element) => /relief-part\\.symcad|jauna deta/i.test(element.title || '')) ?? items[0]
    if (!item) return { clicked: false, count: items.length, titles: [] }
    item.click()
    return { clicked: true, count: items.length, title: item.title }
  })()`)
  log('recent file', JSON.stringify(recentInfo))
  const recent = Boolean(recentInfo?.clicked)
  if (recent) {
    log('opening recent file')
    await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
    await sleep(600)
  } else {
    await click('.start-card.primary')
    await waitFor(async () => !(await exists('.start-screen')), 'workspace')
    await sleep(600)
    await pressCtrl('o')
    await waitDialog('Open SymCad document')
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const filled = fillDialog('Open SymCad document', PART)
      if (filled.status === 0) break
      await sleep(900)
    }
  }
  await waitFor(async () => {
    const text = await client.evaluate('document.body.innerText')
    return /\d[\d\s]*Virsotnes/.test(text) ? text.match(/\d[\d\s]*Virsotnes/)[0] : null
  }, 'part loaded', 60000)
  log('loaded', await client.evaluate("(() => ({ title: document.querySelector('.document-title-input')?.value, vertices: (document.body.innerText.match(/\\d[\\d\\s]*Virsotnes/)||[])[0], toast: document.querySelector('.toast-message')?.innerText }))()"))
  await sleep(800)
  const before = await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[1]")

  // The saved part still has the old 3 mm fillet on every hole rim. Reopen the
  // feature and turn on the screw-head seat: the hole rims must leave the
  // fillet pass and become clean 90° countersinks.
  await click('[data-tab="solid"]')
  await sleep(350)
  const opened = await click('[data-command="fillet"]')
  log('fillet command', opened)
  await waitFor(async () => exists('.solid-feature-layer'), 'fillet dialog', 10000)
  // A saved part may already carry the relief, which collapses the edge list.
  if ((await client.evaluate("document.querySelectorAll('.solid-feature-edge').length")) === 0) {
    await client.evaluate("document.querySelector('.solid-edges-toggle')?.click()")
  }
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.solid-feature-edge').length")) > 0, 'edge list', 15000)
  await sleep(400)
  const edges = await client.evaluate("document.querySelectorAll('.solid-feature-edge').length")
  log('dialog edges', edges)
  const edgeUi = await client.evaluate(`(() => ({
    picks: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => b.innerText),
    rows: [...document.querySelectorAll('.solid-feature-edge')].slice(0, 6).map((b) => b.innerText.replace(/\\s+/g, ' ')),
    bottomRows: [...document.querySelectorAll('.solid-feature-edge')].filter((b) => /apakšpuse|bottom/i.test(b.innerText)).length,
  }))()`)
  log('edge ui', JSON.stringify(edgeUi))

  const checked = await client.evaluate(`(() => {
    const box = document.querySelector('.solid-feature-check input[type="checkbox"]')
    if (!box) return 'no checkbox'
    if (!box.checked) box.click()
    return box.checked
  })()`)
  log('hole rim checked', checked)
  await sleep(500)
  const marker = await client.evaluate("Boolean(document.querySelector('.solid-hole-rim-choice'))")
  log('seat controls', marker)
  const radiusSet = await client.evaluate(`(() => {
    const input = document.querySelector('.solid-hole-rim-radius input')
    if (!input) return 'no radius input'
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '6')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return input.value
  })()`)
  log('radius', radiusSet)
  // A reopened feature may start on Bottom/Both; normalise to Top first.
  await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    groups[0]?.querySelectorAll('.solid-hole-rim-choice button')[0]?.click()
    return true
  })()`)
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.solid-hole-rim-card').length")) > 0, 'rim cards', 15000)
  await sleep(800)
  const rimRows = async () => client.evaluate(`(() => {
    const section = document.querySelector('.solid-feature-rim-sizes')
    const cards = [...document.querySelectorAll('.solid-hole-rim-card')]
    const body = document.querySelector('.solid-feature-body')
    return {
      side: section?.dataset.rimSide ?? null,
      count: cards.length,
      expected: Number(section?.dataset.rimCount ?? 0),
      cardHeight: Math.round(cards[0]?.getBoundingClientRect().height ?? 0),
      rimClient: section?.clientHeight ?? 0,
      rimScroll: section?.scrollHeight ?? 0,
      bodyClient: body?.clientHeight ?? 0,
      bodyScroll: body?.scrollHeight ?? 0,
      values: cards.map((card) => card.querySelector('input')?.value ?? null),
      labels: cards.map((card) => card.querySelector('.solid-hole-rim-name')?.textContent ?? ''),
    }
  })()`)
  const topRows = await rimRows()
  log('rim rows top', JSON.stringify(topRows))
  await shot('docs/screenshots/132-relief-rim-rows-top.png')
  // The seat side control must expose the bottom face and show its own 8 rows.
  const bottomClicked = await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    const buttons = groups[0]?.querySelectorAll('.solid-hole-rim-choice button') ?? []
    buttons[1]?.click()
    return buttons.length
  })()`)
  await sleep(1200)
  const bottomRows = await rimRows()
  log('rim rows bottom', bottomClicked, JSON.stringify(bottomRows))
  await shot('docs/screenshots/133-relief-rim-rows-bottom.png')
  // Both faces at once: one list with 16 cards (8 per face), no hidden rows.
  const bothClicked = await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    const buttons = groups[0]?.querySelectorAll('.solid-hole-rim-choice button') ?? []
    buttons[2]?.click()
    return buttons.length
  })()`)
  await sleep(1200)
  const bothRows = await rimRows()
  log('rim rows both', bothClicked, JSON.stringify(bothRows))
  await shot('docs/screenshots/134-relief-rim-rows-both.png')
  const rowsOk = topRows.side === 'top' && topRows.count === 8 && topRows.expected === 8
    && bottomRows.side === 'bottom' && bottomRows.count === 8 && bottomRows.expected === 8
    && bottomRows.values.every((value) => Number(value) === 6)
    && bothRows.side === 'both' && bothRows.count === 16 && bothRows.expected === 16
    && bothRows.values.every((value) => Number(value) === 6)
    && bothRows.rimScroll <= bothRows.rimClient + 1
    && bothRows.rimClient <= bothRows.bodyClient + 1
    && topRows.rimScroll <= topRows.rimClient + 1 && bottomRows.rimScroll <= bottomRows.rimClient + 1
  log('rim rows verdict', rowsOk)
  if (!rowsOk) throw new Error('per-hole rim rows are not complete for both faces')
  // Back to top for the existing top-seat screenshots.
  await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    groups[0]?.querySelectorAll('.solid-hole-rim-choice button')[0]?.click()
    return true
  })()`)
  await sleep(900)
  await shot('docs/screenshots/128-relief-jauns-priekšskats.png')

  const applied = await client.evaluate(`(() => {
    const button = document.querySelector('.solid-feature-foot .sf-btn.accent')
    if (!button) return 'no apply'
    button.click()
    return 'clicked'
  })()`)
  log('apply', applied)
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'dialog closed', 30000)
  await sleep(2500)
  const after = await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[1]")
  log('vertices before/after', before, after)

  // Reopen the applied feature and move the same 8 seats to the bottom face.
  await click('[data-tab="solid"]')
  await sleep(300)
  await click('[data-command="fillet"]')
  await waitFor(async () => exists('.solid-feature-layer'), 'fillet reopened for bottom', 15000)
  await sleep(600)
  const bottomSide = await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    const buttons = groups[0]?.querySelectorAll('.solid-hole-rim-choice button') ?? []
    buttons[1]?.click()
    return buttons.length
  })()`)
  await sleep(1400)
  const bottomDialog = await client.evaluate(`(() => ({
    side: document.querySelector('.solid-feature-rim-sizes')?.dataset.rimSide ?? null,
    rows: document.querySelectorAll('.solid-hole-rim-card').length,
  }))()`)
  log('bottom dialog', bottomSide, JSON.stringify(bottomDialog))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'bottom apply closed', 30000)
  await sleep(2200)
  const bottomVertices = await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[1]")
  log('bottom apply vertices', bottomVertices, 'rows', bottomDialog.rows)

  // The real request: both faces in one Apply.
  await click('[data-tab="solid"]')
  await sleep(300)
  await click('[data-command="fillet"]')
  await waitFor(async () => exists('.solid-feature-layer'), 'fillet reopened for both', 15000)
  await sleep(600)
  await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    groups[0]?.querySelectorAll('.solid-hole-rim-choice button')[2]?.click()
    return true
  })()`)
  await sleep(1500)
  const bothDialog = await client.evaluate(`(() => ({
    side: document.querySelector('.solid-feature-rim-sizes')?.dataset.rimSide ?? null,
    rows: document.querySelectorAll('.solid-hole-rim-card').length,
  }))()`)
  log('both dialog', JSON.stringify(bothDialog))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'both apply closed', 30000)
  await sleep(2200)
  const bothVertices = await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[1]")
  log('both apply vertices', bothVertices, 'rows', bothDialog.rows)

  // Save the result so the geometry can be inspected offline as well.
  const SAVED = 'C:/Users/daimo/Desktop/SymCad/.tmp/e2e/both-result.symcad'
  try {
    await pressCtrl('s')
    await waitDialog('Save SymCad document', 15000)
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const filled = fillDialog('Save SymCad document', SAVED)
      if (filled.status === 0) break
      await sleep(900)
    }
    await waitFor(async () => existsSync(SAVED), 'both result saved', 15000)
    log('both result saved')
  } catch (error) {
    log('save skipped', String(error?.message ?? error))
  }

  // Top and bottom close-up after Apply: no craters on either face.
  await click('[data-tab="tools"]')
  await sleep(250)
  await click('[data-command="fitView"]')
  await sleep(900)
  await click('[data-tab="solid"]')
  await sleep(300)
  await click('[data-command="viewTop"]')
  await sleep(1000)
  await shot('docs/screenshots/136-relief-abas-puses-augsa.png')
  await click('[data-tab="tools"]')
  await sleep(200)
  await click('[data-command="fitView"]')
  await sleep(800)
  await click('[data-tab="solid"]')
  await sleep(300)
  const bottomView = await click('[data-command="viewBottom"]')
  await sleep(1400)
  await shot('docs/screenshots/135-relief-abas-puses-apaksa.png')
  log('bottom view clicked', bottomView)

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(500)
  await exitChild(one.child, 1500)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try {
    log('body tail', await client.evaluate('document.body.innerText.slice(-700)'))
    log('toast', await client.evaluate("document.querySelector('.toast-message')?.innerText ?? '(none)'"))
    await shot('docs/screenshots/131-relief-kļūda.png')
  } catch (probeError) { log('diagnostics failed', String(probeError)) }
  killApp(9863)
  process.exit(1)
}
