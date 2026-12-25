// Browser check for the assembly tree (nested groups, rename, move) and for
// the tutorial model download (progress text and "Retry" button).
// Run: node scripts/e2e/assembly-tree-model-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|--localstorage-file/i
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400))
  if (!ok) failures.push(label)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const STL = `solid t
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 1 0
endloop
endfacet
endsolid t
`
const STL_BASE64 = Buffer.from(STL).toString('base64')

let harness
try {
  harness = await startHarness({ prefix: 'symcad-tree-model' })
  const { client } = harness
  const waitApp = async () => {
    await client.evaluate('location.reload()')
    await sleep(900)
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && (Boolean(document.querySelector('.start-card.primary')) || Boolean(document.querySelector('.workspace-tab')))"), 'app ready', 45000)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab'))"), 'workspace', 30000)
    await sleep(300)
  }
  const openDemo = async () => {
    await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
    await waitFor(async () => (await client.evaluate("document.querySelectorAll('[data-assembly-tree] [data-assembly-component]').length")) >= 2, 'demo bodies', 30000)
    await sleep(400)
  }

  await waitApp()
  await client.evaluate(`(() => {
    window.__truckCalls = 0
    window.__truckProgress = []
    const base = window.symcad
    const load = async () => {
      window.__truckCalls += 1
      window.__truckProgress.push(document.querySelector('[data-truck-load]')?.textContent || '')
      if (window.__truckCalls === 1) return { ok: false, error: 'http-500' }
      return { ok: true, dataBase64: ${JSON.stringify(STL_BASE64)}, source: 'download' }
    }
    window.symcad = new Proxy(base, {
      get(target, property) {
        if (property === 'loadTutorialModel') return load
        return target[property]
      },
    })
    return true
  })()`)
  await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"insert\"]')?.click(); return true })()")
  await sleep(250)
  await client.evaluate("(() => { document.querySelector('[data-command=\"library\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-preset=\"truck\"] button'))"), 'library dialog')
  await client.evaluate("(() => { document.querySelector('[data-preset=\"truck\"] button')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-truck-load] [data-truck-retry]'))"), 'retry button after failed download')
  const loadDialog = await client.evaluate("document.querySelector('[data-truck-load]')?.textContent || ''")
  check(loadDialog.includes('http-500'), 'Failed model download shows the error in the loading window with a retry button', loadDialog)
  check(await client.evaluate("Boolean(document.querySelector('[data-truck-load] [data-truck-error]'))"), 'The loading window marks the error text')
  check(await client.evaluate("Boolean(document.querySelector('[data-truck-load] [data-truck-close]'))"), 'The loading window offers a close button on error')
  check((await client.evaluate('window.__truckCalls')) === 1, 'Failed download stops after the first missing part')
  await client.evaluate("(() => { document.querySelector('[data-truck-retry]')?.click(); return true })()")
  await waitFor(async () => (await client.evaluate('window.__truckCalls')) >= 7, 'retry loads all six parts', 30000)
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-truck-load]'))")), 'loading window closes after success')
  const progress = await client.evaluate('window.__truckProgress.slice()')
  check(progress.some((text) => /Ielādē modeli… 1\/6/.test(text)), 'The loading window shows the part counter during download', progress.slice(0, 3))
  check(progress.some((text) => /Ielādē modeli… 6\/6/.test(text)), 'The loading window counts up to the last part', progress.slice(-3))
  const truckLabel = await client.evaluate("(() => { const s = window.symcadDebugState(); return Array.isArray(s) ? s.filter((m) => m && typeof m === 'object' && m.name).map((m) => m.name).join('|') : '' })()")
  check(/Oshkosh|M-ATV/i.test(truckLabel), 'The tutorial model is inserted after retry', truckLabel.slice(0, 200))

  await waitApp()
  await client.evaluate(`(() => {
    window.__treeErrors = []
    const original = console.error
    console.error = (...args) => { window.__treeErrors.push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => window.__treeErrors.push(event.message))
    return true
  })()`)
  await openDemo()
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-tree] [data-assembly-component]'))"), 'assembly tree panel')
  const treeCount = await client.evaluate("document.querySelectorAll('[data-assembly-tree] [data-assembly-component]').length")
  check(treeCount >= 2, 'The assembly tree lists the demo components', { treeCount })

  const openForm = async () => {
    await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"insert\"]')?.click(); return true })()")
    await sleep(200)
    await client.evaluate("(() => { document.querySelector('[data-command=\"formSubassembly\"]')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"subassembly\"]'))"), 'subassembly dialog')
  }
  const applyForm = async (name) => {
    await client.evaluate(`(() => {
      const input = document.querySelector('[data-sub-name]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(name)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(150)
    await client.evaluate("(() => { document.querySelector('[data-assembly-apply]')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog]'))")), `form applied ${name}`)
  }
  const firstId = await client.evaluate("document.querySelector('[data-assembly-tree] [data-assembly-component]')?.getAttribute('data-assembly-component') || ''")
  await client.evaluate(`(() => { document.querySelector('[data-assembly-tree] [data-assembly-component="${firstId}"] .asm-tree-node-btn')?.click(); return true })()`)
  await sleep(200)
  await openForm()
  const secondId = await client.evaluate("(() => { const rows = [...document.querySelectorAll('[data-sub-part]')]; const other = rows.find((row) => row.getAttribute('data-sub-part') !== " + JSON.stringify(firstId) + "); if (other) other.querySelector('input')?.click(); return other?.getAttribute('data-sub-part') || '' })()")
  await sleep(150)
  await applyForm('Outer')
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('[data-assembly-tree] [data-assembly-component]').length")) >= 2, 'tree after form')
  const outer = await client.evaluate("(() => { const row = document.querySelector('[data-assembly-tree] [data-subassembly-id]'); return { id: row?.getAttribute('data-subassembly-id') || '', name: row?.getAttribute('data-subassembly-name') || '', members: row?.querySelectorAll('[data-assembly-component]').length || 0 } })()")
  check(outer.name === 'Outer' && outer.members === 2, 'The assembly tree shows the new subassembly and its two components', outer)

  await client.evaluate(`(() => { document.querySelector('[data-assembly-tree] [data-subassembly-rename="${outer.id}"]')?.click(); return true })()`)
  await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('[data-subassembly-rename-input="${outer.id}"]'))`), 'inline rename input')
  await client.evaluate(`(() => {
    const input = document.querySelector('[data-subassembly-rename-input="${outer.id}"]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, 'Renamed')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    return true
  })()`)
  await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('[data-assembly-tree] [data-subassembly-id="${outer.id}"][data-subassembly-name="Renamed"]'))`), 'rename in tree')
  const renameSynced = await client.evaluate(`(() => { const state = window.symcadDebugState(); return Array.isArray(state) ? state.filter((m) => m && typeof m === 'object' && m.assemblyInfo?.subassembly?.id === ${JSON.stringify(outer.id)}).map((m) => m.assemblyInfo.subassembly.name).join('|') : '' })()`)
  check(renameSynced === 'Renamed|Renamed', 'Renaming a subassembly in the tree updates every member', renameSynced)

  const drag = async (sourceSelector, targetSelector) => {
    const ok = await client.evaluate(`(() => {
      const source = document.querySelector(${JSON.stringify(sourceSelector)})
      const target = document.querySelector(${JSON.stringify(targetSelector)})
      if (!source || !target) return false
      const data = new DataTransfer()
      source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
      return true
    })()`)
    if (!ok) throw new Error(`drag failed: ${sourceSelector} -> ${targetSelector}`)
    await sleep(350)
  }
  await drag(`[data-assembly-tree] [data-assembly-component="${secondId}"]`, '[data-assembly-tree] .asm-tree-root-row')
  await waitFor(async () => (await client.evaluate("document.querySelector('[data-assembly-tree] [data-subassembly-id]')?.querySelectorAll('[data-assembly-component]').length || 0")) === 1, 'move component to root')
  check(true, 'Dragging a component to the root removes it from the subassembly')
  await drag(`[data-assembly-tree] [data-assembly-component="${secondId}"]`, `[data-assembly-tree] [data-subassembly-id="${outer.id}"]`)
  await waitFor(async () => (await client.evaluate("document.querySelector('[data-assembly-tree] [data-subassembly-id]')?.querySelectorAll('[data-assembly-component]').length || 0")) === 2, 'move component back')
  check(true, 'Dragging a component onto a subassembly adds it there')

  // Make a second subassembly for the first component and nest it under Outer.
  await client.evaluate(`(() => { document.querySelector('[data-assembly-tree] [data-assembly-component="${firstId}"] .asm-tree-node-btn')?.click(); return true })()`)
  await sleep(200)
  await openForm()
  await applyForm('Inner')
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('[data-assembly-tree] [data-subassembly-id]').length")) >= 2, 'second subassembly')
  const innerId = await client.evaluate("(() => { const row = [...document.querySelectorAll('[data-assembly-tree] [data-subassembly-id]')].find((entry) => entry.getAttribute('data-subassembly-name') === 'Inner'); return row?.getAttribute('data-subassembly-id') || '' })()")
  await drag(`[data-assembly-tree] [data-subassembly-id="${innerId}"] .asm-tree-group-row`, `[data-assembly-tree] [data-subassembly-id="${outer.id}"]`)
  await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('[data-assembly-tree] [data-subassembly-id="${innerId}"][data-subassembly-parent="${outer.id}"]'))`), 'nested subassembly')
  check(true, 'Dragging a subassembly onto another nests it in the tree')

  // Move the remaining Outer component directly into Inner: this is a move between two different subassemblies.
  await drag(`[data-assembly-tree] [data-subassembly-id="${outer.id}"] [data-assembly-component="${secondId}"]`, `[data-assembly-tree] [data-subassembly-id="${innerId}"]`)
  await waitFor(async () => (await client.evaluate(`(() => { const row = document.querySelector('[data-assembly-tree] [data-subassembly-id="${innerId}"]'); return row ? [...row.querySelectorAll('[data-assembly-component]')].map((entry) => entry.getAttribute('data-assembly-component')).sort().join(',') : '' })()`)) === [firstId, secondId].sort().join(','), 'move component between subassemblies')
  check(true, 'Dragging a component from one subassembly to another moves it there')

  const errors = (await client.evaluate('(window.__treeErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the tree and model checks', errors.slice(0, 4))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
