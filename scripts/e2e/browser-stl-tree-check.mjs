// Browser check of STL import feature trees in the Vite app-harness.
//
//   node scripts/e2e/browser-stl-tree-check.mjs
//   SYMCAD_AUDIT_LANGUAGES=lv,en node scripts/e2e/browser-stl-tree-check.mjs
//
// A multi-body STL becomes one mesh per body, each with its own editable tree;
// a single-body STL gets a tree too. Every axis, tree step, and label is
// checked in all eight interface languages.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from './cdp.mjs'
import { log, root } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const LANGUAGES = (process.env.SYMCAD_AUDIT_LANGUAGES ?? ALL_LANGUAGES.join(',')).split(',').filter(Boolean)
const RAW_KEY = /\b(?:ui\.[a-z0-9_]+|ft_[a-z0-9_]+|app\.[a-z0-9_]+)\b/i
const LATVIAN_ONLY = /[āēģīķļņ]/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|Canvas2D|ERR_BLOCKED|net::ERR/i

const LABELS = {
  lv: { imported: 'Importētais ķermenis', width: 'Platums (X)', height: 'Augstums (Y)', length: 'Garums (Z)' },
  en: { imported: 'Imported body', width: 'Width (X)', height: 'Height (Y)', length: 'Length (Z)' },
  ru: { imported: 'Импортированное тело', width: 'Ширина (X)', height: 'Высота (Y)', length: 'Длина (Z)' },
  de: { imported: 'Importierter Körper', width: 'Breite (X)', height: 'Höhe (Y)', length: 'Länge (Z)' },
  uk: { imported: 'Імпортоване тіло', width: 'Ширина (X)', height: 'Висота (Y)', length: 'Довжина (Z)' },
  lt: { imported: 'Importuotas kūnas', width: 'Plotis (X)', height: 'Aukštis (Y)', length: 'Ilgis (Z)' },
  et: { imported: 'Imporditud keha', width: 'Laius (X)', height: 'Kõrgus (Y)', length: 'Pikkus (Z)' },
  kk: { imported: 'Импортталған дене', width: 'Ені (X)', height: 'Биіктігі (Y)', length: 'Ұзындығы (Z)' },
}

function boxTriangles(x0, y0, z0, x1, y1, z1) {
  const p = (x, y, z) => `${x} ${y} ${z}`
  const p000 = p(x0, y0, z0), p100 = p(x1, y0, z0), p010 = p(x0, y1, z0), p110 = p(x1, y1, z0)
  const p001 = p(x0, y0, z1), p101 = p(x1, y0, z1), p011 = p(x0, y1, z1), p111 = p(x1, y1, z1)
  const quads = [
    [p000, p010, p110, p100],
    [p001, p101, p111, p011],
    [p000, p001, p011, p010],
    [p100, p110, p111, p101],
    [p000, p100, p101, p001],
    [p010, p011, p111, p110],
  ]
  const triangles = []
  for (const [a, b, c, d] of quads) triangles.push([a, b, c], [a, c, d])
  return triangles
}

function tetraTriangles(a, b, c, d) {
  return [[a, b, c], [a, d, b], [b, d, c], [c, d, a]]
}

function asciiStl(triangles) {
  let body = ''
  for (const [a, b, c] of triangles) {
    body += '\n  facet normal 0 0 0\n    outer loop'
    body += `\n      vertex ${a}\n      vertex ${b}\n      vertex ${c}`
    body += '\n    endloop\n  endfacet'
  }
  return `solid symcad\n${body}\nendsolid symcad\n`
}

// STL coordinates are Z-up; SymCad turns them upright on import.
// A: 60 wide (X), 20 high (Z in STL), 40 deep (Y in STL).
const MULTI_STL = asciiStl([
  ...boxTriangles(0, 0, 0, 60, 40, 20),
  // B: 30 wide, 30 high, 25 deep.
  ...tetraTriangles('100 0 0', '130 0 0', '100 25 0', '100 0 30'),
])
// Single body: 80 wide, 10 high, 30 deep.
const SINGLE_STL = asciiStl(boxTriangles(0, 0, 0, 80, 30, 10))

let currentLanguage = 'en'
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 800))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}
const js = (value) => JSON.stringify(value)

const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await test()
      if (last) return last
    } catch (error) { last = String(error?.message ?? error) }
    await sleep(120)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const findChrome = () => [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : '',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].filter(Boolean).find((path) => existsSync(path))

const waitForServer = async (url, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try { const response = await fetch(url); if (response.ok) return } catch { /* starting */ }
    await sleep(250)
  }
  throw new Error(`Vite did not answer at ${url}`)
}

const killTree = (child) => {
  if (!child) return
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* gone */ }
  } else { try { child.kill('SIGTERM') } catch { /* gone */ } }
}

let client
const ev = (expr) => client.evaluate(expr)
const click = (selector) => ev(`(() => { const el = document.querySelector(${js(selector)}); if (!el) return false; el.click(); return true })()`)
const count = (selector) => ev(`document.querySelectorAll(${js(selector)}).length`)
const has = (selector) => ev(`Boolean(document.querySelector(${js(selector)}))`)
const textOf = (selector) => ev(`(document.querySelector(${js(selector)})?.innerText ?? '').trim()`)
const state = () => ev('window.symcadDebugState?.() ?? []')

const setNum = (selector, value) => ev(`(() => {
  const el = document.querySelector(${js(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(el, ${js(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  el.blur()
  return true
})()`)

const installErrorCapture = async () => {
  await ev(`(() => {
    window.__errors = []
    const push = (value) => window.__errors.push(String(value).replace(/\\s+/g, ' ').slice(0, 400))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async () => (await ev('(window.__errors || []).slice()')).filter((message) => !NOISE.test(message))

const installHarness = async () => {
  return ev(`(() => {
    window.__nextImport = null
    if (!window.symcad) return false
    const overrides = {
      openMeshFile: async () => {
        const next = window.__nextImport
        window.__nextImport = null
        if (!next) return { canceled: true }
        return { canceled: false, fileName: next.fileName, dataBase64: next.dataBase64 }
      },
    }
    const base = window.symcad
    window.symcad = new Proxy(base, {
      get(target, property, receiver) {
        if (Object.prototype.hasOwnProperty.call(overrides, property)) return overrides[property]
        return Reflect.get(target, property, receiver)
      },
    })
    return true
  })()`)
}

const setLanguage = async (language) => {
  await ev(`(() => {
    localStorage.clear()
    localStorage.setItem('symcad-settings', JSON.stringify({ state: { language: ${js(language)} }, version: 0 }))
    localStorage.setItem('symcad-language', ${js(language)})
    return true
  })()`)
  await ev('location.reload()')
  await sleep(400)
  await waitFor(async () => (await ev('document.body.innerText.length')) > 200, `reload ${language}`, 60000)
  await sleep(500)
}

const enterWorkspace = async () => {
  const clicked = await ev("(() => { const el = document.querySelector('.start-card.primary'); el?.click(); return Boolean(el) })()")
  if (!clicked) throw new Error('start card not found')
  await waitFor(async () => !(await has('.start-screen')), 'workspace', 15000)
  await sleep(400)
}

const importStl = async (fileName, content) => {
  await ev(`(() => { window.__nextImport = { fileName: ${js(fileName)}, dataBase64: ${js(Buffer.from(content, 'utf8').toString('base64'))} }; return true })()`)
  await click('[data-tab="mesh"]')
  await sleep(180)
  const clicked = await click('[data-command="importMesh"]')
  if (!clicked) throw new Error('import mesh command missing')
}

const auditLanguage = async (language) => {
  currentLanguage = language
  check((await installHarness()) === true, `${language}: harness installed`)
  await installErrorCapture()
  await enterWorkspace()
  const labels = LABELS[language]

  // One STL with two loose solids: each solid gets its own editable tree.
  await importStl('multi-body.stl', MULTI_STL)
  await waitFor(async () => (await count('.tree-mesh')) === 2, `${language}: multi STL split into two meshes`, 8000)
  await waitFor(async () => (await state()).length === 2, `${language}: two meshes in state`, 5000)
  await sleep(300)
  const initial = await state()
  check(initial.every((mesh) => mesh.features?.length === 1 && mesh.features[0].kind === 'importedBase'), `${language}: every STL body has its own imported tree`, initial.map((mesh) => mesh.features))
  check(Math.abs(initial[0].size[0] - 60) < 0.01 && Math.abs(initial[0].size[1] - 20) < 0.01 && Math.abs(initial[0].size[2] - 40) < 0.01, `${language}: first body has its STL size`, initial[0].size)
  check(Math.abs(initial[1].size[0] - 30) < 0.01 && Math.abs(initial[1].size[1] - 30) < 0.01 && Math.abs(initial[1].size[2] - 25) < 0.01, `${language}: second body has its STL size`, initial[1].size)
  const toast = await textOf('.toast-message')
  check(Boolean(toast) && !RAW_KEY.test(toast) && !toast.includes('{{'), `${language}: multi import toast is translated`, toast)

  // The selected body shows its feature tree with localized labels.
  check((await count('.feature-tree')) === 1, `${language}: selected STL body shows its feature tree`)
  check((await count('.ft-row')) === 1 && (await ev("document.querySelector('.ft-row')?.getAttribute('data-ft-kind')")) === 'importedBase', `${language}: tree starts with the imported body step`)
  const rowName = await textOf('.ft-row .ft-name')
  check(rowName === labels.imported, `${language}: imported step is translated`, rowName)
  check(await has('[data-ft-imported-note]'), `${language}: imported tree explains resizing`)
  await click('.ft-row .ft-main')
  await waitFor(async () => (await count('.ft-params')) === 1, `${language}: step opens its parameters`, 3000)
  const paramLabels = await ev(`(() => Object.fromEntries([...document.querySelectorAll('.ft-params [data-ft-param]')].map((row) => [row.getAttribute('data-ft-param'), (row.querySelector('span')?.innerText ?? '').trim()])))()`)
  check(paramLabels.width === labels.width && paramLabels.height === labels.height && paramLabels.length === labels.length, `${language}: size fields are translated`, paramLabels)
  const treeText = await textOf('.feature-tree')
  check(!RAW_KEY.test(treeText), `${language}: tree has no raw translation keys`, (treeText.match(RAW_KEY) ?? [''])[0])
  check(!/\{\{[^}]+\}\}/.test(treeText) && !/\b(?:undefined|NaN)\b/.test(treeText), `${language}: tree has no placeholders or bad numbers`)
  if (language !== 'lv') check(!LATVIAN_ONLY.test(treeText), `${language}: tree has no Latvian-only letters`, (treeText.match(LATVIAN_ONLY) ?? [''])[0])

  // Change every size of the first body from its tree.
  const posBefore = initial[0].position
  await setNum('.feature-tree [data-ft-param="width"] input', 90)
  await waitFor(async () => Math.abs((await state())[0].size[0] - 90) < 0.01, `${language}: tree width resizes body`, 6000)
  check(Math.abs((await state())[1].size[0] - 30) < 0.01, `${language}: resizing body one keeps body two unchanged`)
  const afterWidth = await state()
  check(JSON.stringify(afterWidth[0].position) === JSON.stringify(posBefore), `${language}: resizing keeps the body placement`, { before: posBefore, after: afterWidth[0].position })
  await setNum('.feature-tree [data-ft-param="height"] input', 30)
  await waitFor(async () => Math.abs((await state())[0].size[1] - 30) < 0.01, `${language}: tree height resizes body`, 6000)
  await setNum('.feature-tree [data-ft-param="length"] input', 50)
  await waitFor(async () => Math.abs((await state())[0].size[2] - 50) < 0.01, `${language}: tree length resizes body`, 6000)
  const resized = await state()
  check(Math.abs(resized[0].size[0] - 90) < 0.01 && Math.abs(resized[0].size[1] - 30) < 0.01 && Math.abs(resized[0].size[2] - 50) < 0.01, `${language}: all three STL sizes are editable`, resized[0].size)
  check(Math.abs(resized[0].features[0].params.width - 90) < 0.01 && Math.abs(resized[0].features[0].params.height - 30) < 0.01 && Math.abs(resized[0].features[0].params.length - 50) < 0.01, `${language}: tree keeps the new values`, resized[0].features[0].params)

  // Add, disable and delete a step on the imported tree.
  const verticesBeforeBoss = resized[0].vertices
  await click('[data-ft-add="boss"]')
  await waitFor(async () => (await count('.ft-row')) === 2 && ((await state())[0].features?.length ?? 0) === 2, `${language}: step can be added to an STL tree`, 8000)
  const withBoss = await state()
  check(withBoss[0].vertices > verticesBeforeBoss, `${language}: added boss changes the STL geometry`, { before: verticesBeforeBoss, after: withBoss[0].vertices })
  await ev("(() => { const rows = [...document.querySelectorAll('.ft-row')]; const buttons = rows[rows.length - 1]?.querySelectorAll('button'); buttons?.[3]?.click(); return true })()")
  await waitFor(async () => (await state())[0].features?.[1]?.enabled === false, `${language}: step can be disabled`, 5000)
  await waitFor(async () => (await state())[0].vertices === verticesBeforeBoss, `${language}: disabled step removes its geometry`, 6000)
  await ev("(() => { const rows = [...document.querySelectorAll('.ft-row')]; const buttons = rows[rows.length - 1]?.querySelectorAll('button'); buttons?.[4]?.click(); return true })()")
  await waitFor(async () => (await state())[0].features?.length === 1 && (await count('.ft-row')) === 1, `${language}: step can be deleted`, 6000)

  // Select the second body and edit its own tree.
  await ev("(() => { document.querySelectorAll('.tree-mesh-name')[1]?.click(); return true })()")
  await waitFor(async () => (await ev("Boolean(document.querySelectorAll('.tree-mesh')[1]?.classList.contains('chosen'))")), `${language}: second body tree selected`, 4000)
  await sleep(150)
  await click('.ft-row .ft-main')
  await sleep(150)
  const secondWidth = await ev("document.querySelector('.feature-tree [data-ft-param=\"width\"] input')?.value ?? ''")
  check(Number(secondWidth) === 30, `${language}: second body tree shows its own width`, secondWidth)
  await setNum('.feature-tree [data-ft-param="length"] input', 60)
  await waitFor(async () => Math.abs((await state())[1].size[2] - 60) < 0.01, `${language}: second body resizes from its tree`, 6000)
  check(Math.abs((await state())[0].size[2] - 50) < 0.01, `${language}: resizing second body keeps first unchanged`)

  // A single-body STL also gets an editable tree.
  await importStl('single-body.stl', SINGLE_STL)
  await waitFor(async () => (await count('.tree-mesh')) === 3 && (await state()).length === 3, `${language}: single STL imported`, 8000)
  await sleep(250)
  const single = await state()
  check(single[2].features?.length === 1 && single[2].features[0].kind === 'importedBase', `${language}: single STL body has its own tree`, single[2].features)
  await click('.ft-row .ft-main')
  await sleep(150)
  await setNum('.feature-tree [data-ft-param="height"] input', 25)
  await waitFor(async () => Math.abs((await state())[2].size[1] - 25) < 0.01, `${language}: single STL size is editable`, 6000)
  const singleAfter = await state()
  check(Math.abs(singleAfter[2].size[0] - 80) < 0.01 && Math.abs(singleAfter[2].size[2] - 30) < 0.01, `${language}: single STL keeps its other sizes`, singleAfter[2].size)

  const body = await ev('document.body.innerText')
  check(!RAW_KEY.test(body), `${language}: final page has no raw translation keys`, (body.match(RAW_KEY) ?? [''])[0])
  check(!/\{\{[^}]+\}\}/.test(body) && !/\b(?:undefined|NaN)\b/.test(body), `${language}: final page has no placeholders or bad numbers`)
  if (language !== 'lv') check(!LATVIAN_ONLY.test(body), `${language}: final page has no Latvian-only letters`, (body.match(LATVIAN_ONLY) ?? [''])[0])
  const errors = await readErrors()
  check(errors.length === 0, `${language}: no console errors`, errors.slice(0, 4))
}

let vite
let chrome
let profile
try {
  const chromePath = findChrome()
  if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH.')
  const vitePort = Number(process.env.SYMCAD_HARNESS_PORT ?? 5450 + (process.pid % 200))
  const debugPort = Number(process.env.SYMCAD_CDP_PORT ?? 9650 + (process.pid % 200))
  vite = spawn(process.execPath, [
    join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--config', 'vite.harness.config.ts', '--port', String(vitePort), '--strictPort',
  ], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
  vite.stdout.on('data', (chunk) => log('[vite]', String(chunk).trim().slice(0, 160)))
  vite.stderr.on('data', (chunk) => log('[vite!]', String(chunk).trim().slice(0, 160)))
  await waitForServer(`http://localhost:${vitePort}/_app-harness.html`)

  profile = mkdtempSync(join(tmpdir(), 'symcad-stl-tree-'))
  chrome = spawn(chromePath, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--metrics-recording-only', '--mute-audio',
    '--window-size=1600,1000', `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`,
    `http://localhost:${vitePort}/_app-harness.html`,
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  chrome.stderr.on('data', (chunk) => {
    const text = String(chunk).trim()
    if (text && !/DevTools listening/.test(text)) log('[chrome!]', text.slice(0, 160))
  })
  client = await connect(debugPort)
  log('attached', client.url)
  await waitFor(async () => (await ev('document.body.innerText.length')) > 200, 'app ready', 120000)
  for (const language of LANGUAGES) {
    const before = failures.length
    try {
      const labels = LABELS[language]
      if (!labels) throw new Error(`Unknown language ${language}`)
      await setLanguage(language)
      await auditLanguage(language)
    } catch (error) {
      check(false, `${language}: audit crashed`, String(error?.stack ?? error).slice(0, 900))
    }
    log(`language ${language} done: ${failures.length - before} failures`)
  }
} catch (error) {
  check(false, 'STL tree browser check failed to start', String(error?.stack ?? error).slice(0, 1000))
} finally {
  try { client?.close() } catch { /* ignore */ }
  killTree(chrome)
  killTree(vite)
  if (profile) { try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome may lock a file */ } }
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 40).join(' | '))
process.exit(failures.length ? 1 : 0)
