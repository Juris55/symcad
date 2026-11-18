import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * 30-minute large-part soak: each iteration builds a plate with 55 holes, cuts
 * three real threads, checks the result, then starts a fresh design. Tracks
 * heap, failures and any renderer error.
 */
const port = Number(process.argv[2] ?? 9980)
const minutes = Number(process.argv[3] ?? 30)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h = document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const setField = (field, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.solid-feature-layer input[data-field]')].find((node) => (node.getAttribute('data-field') || '') === ${JSON.stringify(field)})
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const tab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[${index}]?.click(); return true })()`)
const newDocument = async () => {
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => (await client.evaluate("(window.symcadDebugState?.() ?? []).length")) === 0, 'blank scene', 20000)
  await sleep(300)
}
const metrics = async () => {
  let heap = null
  try {
    const usage = await client.send('Runtime.getHeapUsage')
    heap = usage?.usedSize ?? null
  } catch { /* ignore */ }
  const page = JSON.parse(await client.evaluate(`JSON.stringify({
    meshes: (window.symcadDebugState?.() ?? []).length,
    holes: (window.symcadDebugState?.()?.[0]?.holeFeature?.holes ?? []).length,
    threaded: (window.symcadDebugState?.()?.[0]?.holeFeature?.holes ?? []).filter((hole) => hole.threaded).length,
    nodes: document.getElementsByTagName('*').length,
    issues: document.querySelector('.issue-panel')?.innerText ?? '',
    errors: (window.__errs ?? []).length,
  })`))
  return { heap, ...page }
}
const createBox = async () => {
  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(300)
    if (!(await click('[data-command="primitiveBox"]'))) throw new Error('no box command')
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(400)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.filter((b) => /izveidot detaļu|create part/i.test(b.innerText || '')).at(-1) ?? buttons.at(-1)
    hit?.click(); return true
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box', 30000)
  await sleep(800)
}
const fiftyFiveHoles = async () => {
  await click('[data-command="hole"]')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(500)
  await tab(1)
  await sleep(250)
  await setField('size', 4)
  await tab(0)
  await sleep(250)
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 11; col += 1) {
      if (!(await click('[data-action="new-hole"]'))) throw new Error('no new-hole')
      await sleep(90)
      await setField('offsetX', -30 + col * 6)
      await setField('offsetZ', -20 + row * 10)
    }
  }
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), '55 holes applied', 600000)
  await sleep(700)
}
const threeThreads = async () => {
  await click('[data-command="thread"]')
  await waitFor(() => exists('.solid-feature-layer'), 'thread dialog', 15000)
  await sleep(700)
  await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('[data-thread-row]')]
    for (const row of rows.slice(0, 3)) row.querySelector('.solid-hole-main')?.click()
    return rows.length
  })()`)
  await sleep(500)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'threads applied', 600000)
  await sleep(700)
}

try {
  const one = await launch(port, 'soak-large')
  client = one.client
  try { await client.send('Page.bringToFront') } catch { /* keep running */ }
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    window.__errs = []
    window.addEventListener('error', (event) => window.__errs.push(String(event.message).slice(0, 200)))
    window.addEventListener('unhandledrejection', (event) => window.__errs.push('rej: ' + String(event.reason).slice(0, 200)))
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(1500)

  const start = Date.now()
  const endAt = start + minutes * 60_000
  const baseline = await metrics()
  log('baseline', JSON.stringify(baseline))
  let lastReport = 0
  let iterations = 0
  let failures = 0

  while (Date.now() < endAt) {
    iterations += 1
    try {
      await newDocument()
      await createBox()
      await fiftyFiveHoles()
      await threeThreads()
      const state = await metrics()
      if (state.meshes !== 1) throw new Error(`scene has ${state.meshes} meshes`)
      if (state.holes !== 55) throw new Error(`stored ${state.holes} holes`)
      if (state.threaded !== 3) throw new Error(`threaded ${state.threaded}/3`)
      if (state.issues) throw new Error(`error panel: ${state.issues.slice(0, 140)}`)
      log('iteration ok', JSON.stringify({ iteration: iterations, heapMB: state.heap ? Math.round(state.heap / 1048576) : null, nodes: state.nodes }))
    } catch (error) {
      failures += 1
      log('iteration failed', String(error).slice(0, 300))
    }
    try { await newDocument() } catch { /* next iteration retries */ }

    const elapsed = Date.now() - start
    if (elapsed - lastReport > 60_000) {
      lastReport = elapsed
      const current = await metrics()
      log('minute', Math.round(elapsed / 60_000), JSON.stringify({ heapMB: current.heap ? Math.round(current.heap / 1048576) : null, meshes: current.meshes, nodes: current.nodes, issues: Boolean(current.issues), iterations, failures, errors: current.errors }))
    }
  }

  const final = await metrics()
  const errors = await client.evaluate('JSON.stringify(window.__errs ?? [])')
  const growth = final.heap && baseline.heap ? final.heap - baseline.heap : 0
  const errorsList = JSON.parse(errors)
  log('final', JSON.stringify({ ...final, heapMB: final.heap ? Math.round(final.heap / 1048576) : null, heapGrowthMB: Math.round(growth / 1048576), iterations, failures, errors: errorsList.slice(0, 5) }))
  const ok = failures === 0 && errorsList.length === 0 && !final.issues && final.meshes === 0 && growth < 1200 * 1048576
  log(ok ? 'PASS' : 'FAIL', JSON.stringify({ minutes, iterations, failures, heapGrowthMB: Math.round(growth / 1048576), errors: errorsList.length }))
  await exitChild(one.child, ok ? 0 : 1)
  process.exit(ok ? 0 : 1)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
