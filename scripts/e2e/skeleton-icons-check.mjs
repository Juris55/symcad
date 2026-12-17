// Browser check for the Solid tab skeleton view and for unique ribbon icons.
// Run: node scripts/e2e/skeleton-icons-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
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

const SKELETON = {
  en: { cmd: 'Skeleton view', title: 'Solid skeleton view', active: 'Active', xray: 'X-ray', skeleton: 'Skeleton', wireframe: 'Wireframe', ghost: 'Ghost', shaded: 'Normal', footerXray: 'X-ray', footerSkeleton: 'Skeleton' },
  lv: { cmd: 'Skeleta skats', title: 'Cietvielas skeleta skats', active: 'Aktīvs', xray: 'Rentgena skats', skeleton: 'Skelets', wireframe: 'Stiepļu rāmis', ghost: 'Spoks', shaded: 'Parasts', footerXray: 'Rentgena skats', footerSkeleton: 'Skelets' },
  ru: { cmd: 'Скелетный вид', title: 'Просмотр скелета тела', active: 'Активно', xray: 'Рентген', skeleton: 'Скелет', wireframe: 'Каркас', ghost: 'Призрак', shaded: 'Обычный', footerXray: 'Рентген', footerSkeleton: 'Скелет' },
  de: { cmd: 'Skelettansicht', title: 'Skelettansicht des Volumenkörpers', active: 'Aktiv', xray: 'Röntgen', skeleton: 'Skelett', wireframe: 'Drahtgitter', ghost: 'Geist', shaded: 'Normal', footerXray: 'Röntgen', footerSkeleton: 'Skelett' },
  uk: { cmd: 'Перегляд скелета', title: 'Перегляд скелета тіла', active: 'Активний', xray: 'Рентген', skeleton: 'Скелет', wireframe: 'Каркас', ghost: 'Привид', shaded: 'Звичайний', footerXray: 'Рентген', footerSkeleton: 'Скелет' },
  lt: { cmd: 'Skeleto vaizdas', title: 'Kietojo kūno skeleto vaizdas', active: 'Aktyvus', xray: 'Rentgenas', skeleton: 'Skeletas', wireframe: 'Vielinis rėmas', ghost: 'Vaiduoklis', shaded: 'Įprastas', footerXray: 'Rentgenas', footerSkeleton: 'Skeletas' },
  et: { cmd: 'Skeletivaade', title: 'Keha skeleti vaade', active: 'Aktiivne', xray: 'Röntgen', skeleton: 'Skelett', wireframe: 'Traatvõrk', ghost: 'Kummitus', shaded: 'Tavaline', footerXray: 'Röntgen', footerSkeleton: 'Skelett' },
  kk: { cmd: 'Қаңқа көрінісі', title: 'Дененің қаңқа көрінісі', active: 'Белсенді', xray: 'Рентген', skeleton: 'Қаңқа', wireframe: 'Каркас', ghost: 'Елес', shaded: 'Қалыпты', footerXray: 'Рентген', footerSkeleton: 'Қаңқа' },
}
const TABS = ['design', 'solid', 'surface', 'mesh', 'sheet', 'tools', 'inspect', 'insert']

let harness
try {
  harness = await startHarness({ prefix: 'symcad-skeleton-icons' })
  const { client } = harness
  await client.evaluate(`(() => {
    window.__skErrors = []
    window.addEventListener('error', (event) => window.__skErrors.push(String(event.message || event.error || 'error')))
    window.addEventListener('unhandledrejection', (event) => window.__skErrors.push(String(event.reason || 'rejection')))
    return true
  })()`)

  const openWorkspace = async (language) => {
    if (language) {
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
      await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"solid\"]') || document.querySelector('.start-card.primary'))"), `loaded ${language}`, 45000)
    }
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"solid\"]'))"), 'workspace', 30000)
    await sleep(250)
    await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
    await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 1, 'demo body', 20000)
    await sleep(500)
  }
  const tab = async (key) => {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="${key}"]')?.click(); return true })()`)
    await sleep(200)
  }
  const debug = async () => client.evaluate('window.symcadDebugSkeleton ? window.symcadDebugSkeleton() : null')
  const clickMode = async (mode) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-skeleton-mode="${mode}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`skeleton mode missing: ${mode}`)
    await sleep(450)
  }

  // ── Skeleton dialog and live variants ────────────────────────────────────
  await openWorkspace()
  await tab('solid')
  const cmdTitle = await client.evaluate("document.querySelector('[data-command=\"skeletonView\"]')?.getAttribute('title') || ''")
  check(cmdTitle === SKELETON.lv.cmd, 'Skeleton command is in the Solid tab in Latvian', cmdTitle)
  const clicked = await client.evaluate("(() => { const b = document.querySelector('[data-command=\"skeletonView\"]'); if (!b) return false; b.click(); return true })()")
  check(clicked, 'Skeleton command opens the dialog')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-skeleton-dialog]'))"), 'skeleton dialog')
  const dialogTitle = await client.evaluate("document.querySelector('[data-skeleton-dialog] header strong')?.textContent || ''")
  check(dialogTitle === SKELETON.lv.title, 'Skeleton dialog title is translated', dialogTitle)
  const modes = await client.evaluate("[...document.querySelectorAll('[data-skeleton-mode]')].map((b) => b.getAttribute('data-skeleton-mode'))")
  check(JSON.stringify(modes) === JSON.stringify(['shaded', 'xray', 'skeleton', 'wireframe', 'ghost']), 'Skeleton dialog offers 5 variants', modes)

  await clickMode('shaded')
  let state = await debug()
  check(state && state.meshCount > 0 && state.edgeCount === 0 && state.transparent === false && state.wireframe === false && state.opacity === 1, 'Normal view: opaque solid, no skeleton edges', state)
  await clickMode('xray')
  state = await debug()
  check(state && state.mode === 'xray' && state.meshCount > 0 && state.edgeCount > 0 && state.transparent === true && state.wireframe === false && Math.abs(state.opacity - 0.18) < 0.01, 'X-ray: transparent body with internal edge overlay', state)
  const footerXray = await client.evaluate("document.querySelector('.browser-footer-count')?.textContent || ''")
  check(footerXray === SKELETON.lv.footerXray, 'Status bar shows X-ray translation', footerXray)
  await clickMode('skeleton')
  state = await debug()
  check(state && state.mode === 'skeleton' && state.meshCount > 0 && state.edgeCount > 0 && state.transparent === true && state.wireframe === false && Math.abs(state.opacity - 0.06) < 0.01, 'Skeleton: faint body with full edge skeleton', state)
  const footerSkeleton = await client.evaluate("document.querySelector('.browser-footer-count')?.textContent || ''")
  check(footerSkeleton === SKELETON.lv.footerSkeleton, 'Status bar shows Skeleton translation', footerSkeleton)
  await clickMode('wireframe')
  state = await debug()
  check(state && state.mode === 'wireframe' && state.wireframe === true && state.edgeCount === 0 && state.transparent === false, 'Wireframe: all triangle edges', state)
  await clickMode('ghost')
  state = await debug()
  check(state && state.mode === 'ghost' && state.transparent === true && state.edgeCount === 0 && Math.abs(state.opacity - 0.28) < 0.01, 'Ghost: translucent body', state)
  const activeText = await client.evaluate("document.querySelector('[data-skeleton-mode=\"ghost\"] [data-skeleton-active]')?.textContent || ''")
  check(activeText === SKELETON.lv.active, 'Active variant is marked', activeText)
  await client.evaluate("(() => { document.querySelector('[data-skeleton-dialog] footer button')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-skeleton-dialog]'))")), 'dialog closed')
  // Back to normal for the icon pass.
  await tab('solid')
  await client.evaluate("(() => { document.querySelector('[data-command=\"skeletonView\"]')?.click(); return true })()")
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-skeleton-dialog]'))"), 'dialog reopened')
  await clickMode('shaded')
  await client.evaluate("(() => { document.querySelector('[data-skeleton-dialog] footer button')?.click(); return true })()")

  // ── Every ribbon button has its own icon and every icon resolves ─────────
  const htmlToCommand = {}
  const aiCommands = new Set(['textToCad', 'drawingAnalysis'])
  const missing = []
  const duplicates = []
  let totalButtons = 0
  for (const key of TABS) {
    await tab(key)
    const buttons = await client.evaluate(`(() => [...document.querySelectorAll('.ribbon [data-command]')].map((b) => {
      const glyph = b.querySelector('.command-glyph')
      return { command: b.getAttribute('data-command'), html: glyph ? glyph.innerHTML : '', title: b.getAttribute('title') || '' }
    }))()`)
    for (const button of buttons) {
      totalButtons += 1
      if (!button.html) { missing.push(`${key}:${button.command}`); continue }
      const id = `${key}:${button.command}`
      // The two AI buttons repeat on every tab with the same icon.
      if (aiCommands.has(button.command)) {
        if (htmlToCommand[button.html] && htmlToCommand[button.html] !== button.command) duplicates.push([htmlToCommand[button.html], id])
        htmlToCommand[button.html] = button.command
        continue
      }
      if (htmlToCommand[button.html]) duplicates.push([htmlToCommand[button.html], id])
      else htmlToCommand[button.html] = id
    }
  }
  const uniqueMarkup = Object.keys(htmlToCommand).length
  check(totalButtons >= 188 && uniqueMarkup >= 175, 'All ribbon buttons were visited', { totalButtons, uniqueMarkup })
  check(missing.length === 0, 'Every ribbon button has a bundled icon (no fallback)', missing.slice(0, 12))
  check(duplicates.length === 0, 'Every ribbon button icon is visually unique', duplicates.slice(0, 12))

  // ── Eight languages ──────────────────────────────────────────────────────
  for (const [language, expected] of Object.entries(SKELETON)) {
    if (language === 'lv') continue
    await openWorkspace(language)
    await tab('solid')
    const seen = await client.evaluate(`(() => {
      const b = document.querySelector('[data-command="skeletonView"]')
      const title = b?.getAttribute('title') || ''
      b?.click()
      return { title, dialog: Boolean(document.querySelector('[data-skeleton-dialog]')) }
    })()`)
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-skeleton-dialog]'))"), `dialog ${language}`)
    const labels = await client.evaluate(`(() => {
      const read = (mode) => document.querySelector('[data-skeleton-mode="' + mode + '"] strong')?.textContent || ''
      return {
        title: document.querySelector('[data-skeleton-dialog] header strong')?.textContent || '',
        shaded: read('shaded'), xray: read('xray'), skeleton: read('skeleton'), wireframe: read('wireframe'), ghost: read('ghost'),
        raw: (document.querySelector('[data-skeleton-dialog]')?.innerText.match(/\\bskeleton[A-Z][A-Za-z]+/g) || []).slice(0, 5),
      }
    })()`)
    const wrong = ['title', 'shaded', 'xray', 'skeleton', 'wireframe', 'ghost'].filter((field) => {
      const want = field === 'title' ? expected.title : expected[field]
      return labels[field] !== want
    })
    check(seen.title === expected.cmd && labels.title === expected.title && wrong.length === 0 && labels.raw.length === 0,
      `Skeleton view translated in ${language}`,
      wrong.length || labels.raw.length ? { title: seen.title, wantCmd: expected.cmd, labels, wrong } : 'ok')
    await client.evaluate("(() => { document.querySelector('[data-skeleton-dialog] footer button')?.click(); return true })()")
    await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-skeleton-dialog]'))")), `dialog closed ${language}`)
  }

  const errors = (await client.evaluate('(window.__skErrors || []).slice()')).filter((message) => !/WebGL|ResizeObserver|GPU stall|--localstorage|Electron Security/i.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
