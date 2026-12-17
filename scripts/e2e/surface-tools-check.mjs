// Browser check for surface tools: Delete Face, Replace Face, Move Face,
// Flatten Surface and Trim Surface, plus translations in all eight languages.
// Run: node scripts/e2e/surface-tools-check.mjs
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
const near = (a, b, tolerance = 0.05) => Math.abs(a - b) <= tolerance

const LABELS = {
  lv: { surfaceDeleteFace: 'Dzēst virsmu', surfaceReplaceFace: 'Nomainīt virsmu', surfaceMoveFace: 'Pārvietot virsmu', surfaceFlatten: 'Saplacināt virsmu', trimSurface: 'Apgriezt virsmu' },
  en: { surfaceDeleteFace: 'Delete Face', surfaceReplaceFace: 'Replace Face', surfaceMoveFace: 'Move Face', surfaceFlatten: 'Flatten Surface', trimSurface: 'Trim Surface' },
  ru: { surfaceDeleteFace: 'Удалить грань', surfaceReplaceFace: 'Заменить грань', surfaceMoveFace: 'Переместить грань', surfaceFlatten: 'Развернуть поверхность', trimSurface: 'Обрезать поверхность' },
  de: { surfaceDeleteFace: 'Fläche löschen', surfaceReplaceFace: 'Fläche ersetzen', surfaceMoveFace: 'Fläche verschieben', surfaceFlatten: 'Fläche abflachen', trimSurface: 'Fläche trimmen' },
  uk: { surfaceDeleteFace: 'Видалити грань', surfaceReplaceFace: 'Замінити грань', surfaceMoveFace: 'Перемістити грань', surfaceFlatten: 'Розгорнути поверхню', trimSurface: 'Обрізати поверхню' },
  lt: { surfaceDeleteFace: 'Ištrinti paviršių', surfaceReplaceFace: 'Pakeisti paviršių', surfaceMoveFace: 'Perkelti paviršių', surfaceFlatten: 'Išlyginti paviršių', trimSurface: 'Apkirpti paviršių' },
  et: { surfaceDeleteFace: 'Kustuta pind', surfaceReplaceFace: 'Asenda pind', surfaceMoveFace: 'Liiguta pinda', surfaceFlatten: 'Tasanda pind', trimSurface: 'Kärbi pinda' },
  kk: { surfaceDeleteFace: 'Бетті жою', surfaceReplaceFace: 'Бетті ауыстыру', surfaceMoveFace: 'Бетті жылжыту', surfaceFlatten: 'Бетті тегістеу', trimSurface: 'Бетті кесу' },
}
const DIALOG_KINDS = {
  surfaceDeleteFace: 'deleteFace',
  surfaceReplaceFace: 'replaceFace',
  surfaceMoveFace: 'moveFace',
  surfaceFlatten: 'flatten',
  trimSurface: 'trim',
}

const SPLIT_LABELS = {
  lv: 'Sadalīt ķermeni',
  en: 'Split body',
  ru: 'Разделить тело',
  de: 'Körper teilen',
  uk: 'Розділити тіло',
  lt: 'Padalinti kūną',
  et: 'Poolita keha',
  kk: 'Денені бөлу',
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-surface-tools' })
  const { client } = harness

  const setLanguage = async (language) => {
    await client.evaluate(`(() => {
      try {
        const raw = localStorage.getItem('symcad-settings')
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
        parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
        localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      } catch { /* ignore */ }
      localStorage.setItem('symcad-language', ${JSON.stringify(language)})
      return true
    })()`)
    await client.evaluate('location.reload()')
    await sleep(800)
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && (Boolean(document.querySelector('.start-card.primary')) || Boolean(document.querySelector('.workspace-tab[data-tab=\"surface\"]')))"), `app ready ${language}`, 45000)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"surface\"]'))"), 'workspace', 30000)
    await sleep(300)
  }

  const openDemo = async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        if ((await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2) {
          await sleep(600)
          return
        }
        await sleep(300)
      }
    }
    throw new Error('timeout: demo bodies')
  }

  const tab = async (key) => {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="${key}"]')?.click(); return true })()`)
    await sleep(300)
  }

  const clickCommand = async (key) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-command="${key}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`ribbon command not found: ${key}`)
    await sleep(300)
  }

  const selectMesh = async (id) => {
    await client.evaluate(`(() => { document.querySelector('.tree-mesh[data-mesh-id="${id}"] .tree-mesh-name')?.click(); return true })()`)
    await sleep(250)
  }

  const debugMeshes = async () => client.evaluate(`(() => {
    const state = window.symcadDebugState()
    return state.filter((entry) => entry && typeof entry === 'object' && 'id' in entry).map((mesh) => ({
      id: mesh.id, name: mesh.name, size: mesh.size, min: mesh.min, vertices: mesh.vertices, triangles: mesh.triangles,
    }))
  })()`)
  const meshState = async (id) => (await debugMeshes()).find((mesh) => mesh.id === id)

  const setInput = async (selector, value) => {
    const ok = await client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!ok) throw new Error(`input not found: ${selector}`)
    await sleep(200)
  }

  const closeDialog = async (kind) => {
    await client.evaluate(`(() => { document.querySelector('[data-surface-dialog="${kind}"] header button')?.click(); return true })()`)
    await waitFor(async () => !(await client.evaluate(`Boolean(document.querySelector('[data-surface-dialog="${kind}"]'))`)), `close ${kind}`)
  }

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__srfErrors = []
    const push = (value) => window.__srfErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  await openDemo()
  await tab('surface')
  const titles = await client.evaluate(`(() => {
    const keys = ['surfaceDeleteFace', 'surfaceReplaceFace', 'surfaceMoveFace', 'surfaceFlatten', 'trimSurface']
    return Object.fromEntries(keys.map((key) => [key, document.querySelector('[data-command="' + key + '"]')?.getAttribute('title') || '']))
  })()`)
  const mismatch = Object.fromEntries(Object.keys(LABELS.lv).filter((key) => titles[key] !== LABELS.lv[key]).map((key) => [key, { got: titles[key], want: LABELS.lv[key] }]))
  check(Object.keys(mismatch).length === 0, 'Surface tab shows all five surface tools in Latvian', Object.keys(mismatch).length ? mismatch : titles)

  const first = (await debugMeshes())[0]
  check(Boolean(first) && Array.isArray(first.size), 'Demo has a body with a bounding box', first && { name: first.name, size: first.size, triangles: first.triangles })
  const id = first.id
  await selectMesh(id)
  const start = await meshState(id)

  // ── Split body and Trim Surface are two separate commands ─────────────────
  const lvSplitTitle = await client.evaluate("(() => { document.querySelector('.workspace-tab[data-tab=\"solid\"]')?.click(); return true })()")
  await sleep(300)
  const splitLabel = await client.evaluate("document.querySelector('[data-command=\"splitBody\"]')?.getAttribute('title') || ''")
  check(lvSplitTitle && splitLabel === 'Sadalīt ķermeni', 'Split body has its own command on the Solid tab', { splitLabel })
  await clickCommand('splitBody')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.split-mesh-layer'))"), 'split body dialog')
  const splitTitle = await client.evaluate("document.querySelector('.split-mesh-layer strong')?.textContent || ''")
  check(splitTitle === 'Sadalīt ķermeni', 'Split body opens the split dialog', { splitTitle })
  await client.evaluate("(() => { document.querySelector('.split-mesh-layer footer button')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.split-mesh-layer'))")), 'split dialog closed')
  await tab('surface')
  const trimLabel = await client.evaluate("document.querySelector('[data-command=\"trimSurface\"]')?.getAttribute('title') || ''")
  check(trimLabel === LABELS.lv.trimSurface, 'Trim Surface has its own command on the Surface tab', { trimLabel })
  const surfaceHasSplitBody = await client.evaluate("Boolean(document.querySelector('[data-command=\"splitBody\"]'))")
  check(!surfaceHasSplitBody, 'Surface tab no longer hosts the Split body command', { surfaceHasSplitBody })

  // ── Move Face ─────────────────────────────────────────────────────────────
  await clickCommand('surfaceMoveFace')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-surface-dialog=\"moveFace\"]'))"), 'move face dialog')
  const moveTitle = await client.evaluate("document.querySelector('[data-surface-dialog=\"moveFace\"] header strong')?.textContent || ''")
  check(moveTitle === LABELS.lv.surfaceMoveFace, 'Move Face dialog title in Latvian', moveTitle)
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"moveFace\"] [data-surface-axis=\"y\"]')?.click(); document.querySelector('[data-surface-dialog=\"moveFace\"] [data-surface-side=\"positive\"]')?.click(); return true })()")
  await setInput('[data-surface-dialog="moveFace"] [data-surface-value]', '10')
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"moveFace\"] [data-surface-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-surface-dialog]'))")), 'move face applied')
  const moved = await meshState(id)
  check(near(moved.size[1], start.size[1] + 10) && near(moved.min[1], start.min[1]) && near(moved.size[0], start.size[0]), 'Move Face moves the top face 10 mm outward', { before: { min: start.min, size: start.size }, after: { min: moved.min, size: moved.size } })

  // ── Replace Face ──────────────────────────────────────────────────────────
  await clickCommand('surfaceReplaceFace')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-surface-dialog=\"replaceFace\"]'))"), 'replace face dialog')
  const replaceTitle = await client.evaluate("document.querySelector('[data-surface-dialog=\"replaceFace\"] header strong')?.textContent || ''")
  check(replaceTitle === LABELS.lv.surfaceReplaceFace, 'Replace Face dialog title in Latvian', replaceTitle)
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"replaceFace\"] [data-surface-axis=\"y\"]')?.click(); document.querySelector('[data-surface-dialog=\"replaceFace\"] [data-surface-side=\"positive\"]')?.click(); return true })()")
  const maxY = moved.min[1] + moved.size[1]
  await setInput('[data-surface-dialog="replaceFace"] [data-surface-value]', String(Math.round((maxY + 5) * 100) / 100))
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"replaceFace\"] [data-surface-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-surface-dialog]'))")), 'replace face applied')
  const replaced = await meshState(id)
  check(near(replaced.size[1], moved.size[1] + 5) && near(replaced.min[1], moved.min[1]), 'Replace Face puts the top face on the new plane', { before: { min: moved.min, size: moved.size }, after: { min: replaced.min, size: replaced.size } })

  // ── Delete Face ───────────────────────────────────────────────────────────
  await clickCommand('surfaceDeleteFace')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-surface-dialog=\"deleteFace\"]'))"), 'delete face dialog')
  const deleteTitle = await client.evaluate("document.querySelector('[data-surface-dialog=\"deleteFace\"] header strong')?.textContent || ''")
  check(deleteTitle === LABELS.lv.surfaceDeleteFace, 'Delete Face dialog title in Latvian', deleteTitle)
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"deleteFace\"] [data-surface-axis=\"y\"]')?.click(); document.querySelector('[data-surface-dialog=\"deleteFace\"] [data-surface-side=\"positive\"]')?.click(); return true })()")
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"deleteFace\"] [data-surface-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-surface-dialog]'))")), 'delete face applied')
  const deleted = await meshState(id)
  check(deleted.triangles < replaced.triangles && near(deleted.size[1], replaced.size[1]), 'Delete Face removes the outer face triangles and opens the body', { triangles: { before: replaced.triangles, after: deleted.triangles }, size: deleted.size })

  // ── Trim Surface ──────────────────────────────────────────────────────────
  await clickCommand('trimSurface')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-surface-dialog=\"trim\"]'))"), 'trim surface dialog')
  const trimTitle = await client.evaluate("document.querySelector('[data-surface-dialog=\"trim\"] header strong')?.textContent || ''")
  check(trimTitle === LABELS.lv.trimSurface, 'Trim Surface dialog title in Latvian', trimTitle)
  const trimPlane = Math.round((deleted.min[1] + deleted.size[1] / 2) * 100) / 100
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"trim\"] [data-surface-axis=\"y\"]')?.click(); document.querySelector('[data-surface-dialog=\"trim\"] [data-surface-keep=\"positive\"]')?.click(); return true })()")
  await setInput('[data-surface-dialog="trim"] [data-surface-value]', String(trimPlane))
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"trim\"] [data-surface-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-surface-dialog]'))")), 'trim applied')
  const trimmed = await meshState(id)
  check(near(trimmed.size[1], deleted.size[1] / 2) && near(trimmed.min[1], trimPlane), 'Trim Surface keeps the chosen half at the trim plane', { before: { min: deleted.min, size: deleted.size }, after: { min: trimmed.min, size: trimmed.size }, plane: trimPlane })

  // ── Flatten Surface ───────────────────────────────────────────────────────
  await clickCommand('surfaceFlatten')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-surface-dialog=\"flatten\"]'))"), 'flatten surface dialog')
  const flattenTitle = await client.evaluate("document.querySelector('[data-surface-dialog=\"flatten\"] header strong')?.textContent || ''")
  check(flattenTitle === LABELS.lv.surfaceFlatten, 'Flatten Surface dialog title in Latvian', flattenTitle)
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"flatten\"] [data-surface-axis=\"y\"]')?.click(); return true })()")
  await client.evaluate("(() => { document.querySelector('[data-surface-dialog=\"flatten\"] [data-surface-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-surface-dialog]'))")), 'flatten applied')
  const flat = await meshState(id)
  check(flat.size[1] < 0.01 && near(flat.size[0], trimmed.size[0]) && near(flat.size[2], trimmed.size[2]), 'Flatten Surface projects the body onto the Y plane', { before: trimmed.size, after: flat.size })

  // ── All eight languages: command labels and dialog titles ─────────────────
  for (const [language, expected] of Object.entries(LABELS)) {
    await setLanguage(language)
    await openDemo()
    await tab('surface')
    const seen = await client.evaluate(`(() => {
      const keys = ['surfaceDeleteFace', 'surfaceReplaceFace', 'surfaceMoveFace', 'surfaceFlatten', 'trimSurface']
      return Object.fromEntries(keys.map((key) => [key, document.querySelector('[data-command="' + key + '"]')?.getAttribute('title') || '']))
    })()`)
    const wrong = Object.keys(expected).filter((key) => seen[key] !== expected[key])
    check(wrong.length === 0, `Surface commands in ${language}`, wrong.length ? Object.fromEntries(wrong.map((key) => [key, { got: seen[key], want: expected[key] }])) : seen)
    await tab('solid')
    const splitSeen = await client.evaluate("document.querySelector('[data-command=\"splitBody\"]')?.getAttribute('title') || ''")
    check(splitSeen === SPLIT_LABELS[language], `Split body command in ${language}`, { got: splitSeen, want: SPLIT_LABELS[language] })
    await clickCommand('splitBody')
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.split-mesh-layer'))"), `split dialog ${language}`)
    const splitDialogTitle = await client.evaluate("document.querySelector('.split-mesh-layer strong')?.textContent || ''")
    check(splitDialogTitle === SPLIT_LABELS[language], `Split body dialog in ${language}`, { got: splitDialogTitle, want: SPLIT_LABELS[language] })
    await client.evaluate("(() => { document.querySelector('.split-mesh-layer footer button')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.split-mesh-layer'))")), `split dialog closed ${language}`)
    await tab('surface')
    const firstId = await client.evaluate("document.querySelector('.tree-mesh[data-mesh-id]')?.getAttribute('data-mesh-id') || ''")
    await selectMesh(firstId)
    let dialogsOk = true
    const details = {}
    for (const [key, kind] of Object.entries(DIALOG_KINDS)) {
      await clickCommand(key)
      await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('[data-surface-dialog="${kind}"]'))`), `dialog ${kind} ${language}`)
      const title = await client.evaluate(`document.querySelector('[data-surface-dialog="${kind}"] header strong')?.textContent || ''`)
      const raw = await client.evaluate(`(() => { const text = document.querySelector('[data-surface-dialog="${kind}"]')?.innerText || ''; return (text.match(/\\bsrf_[a-z_]+/g) || []).slice(0, 5) })()`)
      if (title !== expected[key] || raw.length) {
        dialogsOk = false
        details[key] = { title, want: expected[key], raw }
      }
      await closeDialog(kind)
    }
    check(dialogsOk, `Surface dialogs in ${language}`, dialogsOk ? `${Object.keys(DIALOG_KINDS).length} titles` : details)
  }

  const errors = (await client.evaluate('(window.__srfErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
