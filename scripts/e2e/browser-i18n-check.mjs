// Permanent browser check for the app-harness: run every self-test in all
// eight interface languages and verify the built-in part name is translated.
//
//   npm run test:browser-i18n
//
// The script starts Vite and headless Chrome itself, so it also works in CI.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from './cdp.mjs'
import { log, root } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const requested = (process.env.SYMCAD_LANGUAGES ?? '').split(',').map((code) => code.trim()).filter(Boolean)
const LANGUAGES = requested.length ? ALL_LANGUAGES.filter((code) => requested.includes(code)) : ALL_LANGUAGES
const DEFAULT_NAMES = {
  en: 'Mounting plate',
  lv: 'Pamatplāksne',
  ru: 'Монтажная пластина',
  de: 'Montageplatte',
  uk: 'Монтажна пластина',
  lt: 'Montavimo plokštė',
  et: 'Kinnitusplaat',
  kk: 'Бекіту тақтасы',
}
const SELF_TEST_TOTAL = 80
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing)\.[a-z0-9_]+\b/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource/i

process.env.SYMCAD_CDP_TIMEOUT ??= '120000'
const vitePort = Number(process.env.SYMCAD_HARNESS_PORT ?? 5200 + (process.pid % 300))
const debugPort = Number(process.env.SYMCAD_CDP_PORT ?? 9400 + (process.pid % 300))
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 700))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}

const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await test()
      if (last) return last
    } catch (error) {
      last = String(error?.message ?? error)
    }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const findChrome = () => {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe') : '',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)
  return candidates.find((path) => existsSync(path))
}

const waitForServer = async (url, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch { /* Vite is still starting */ }
    await sleep(250)
  }
  throw new Error(`Vite did not answer at ${url}`)
}

const setLanguage = async (client, language) => {
  await client.evaluate(`(() => {
    try {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
    } catch { /* a broken store is replaced on the next write */ }
    localStorage.setItem('symcad-language', ${JSON.stringify(language)})
    return true
  })()`)
  await client.evaluate('location.reload()')
  await sleep(500)
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, `reload ${language}`)
  await sleep(700)
}

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__i18nErrors = []
    const push = (value) => {
      const text = String(value).replace(/\\s+/g, ' ').slice(0, 300)
      window.__i18nErrors.push(text)
    }
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}

const enterWorkspace = async (client, language) => {
  const clicked = await client.evaluate("(() => { const button = document.querySelector('.start-card.primary'); button?.click(); return Boolean(button) })()")
  if (!clicked) throw new Error(`${language}: start card not found`)
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), `workspace ${language}`)
  await sleep(500)
}

const readDefaultName = async (client) => client.evaluate(`(() => ({
  rows: [...document.querySelectorAll('.property-row')].map((row) => ({
    label: row.querySelector('span')?.innerText.trim() ?? '',
    value: row.querySelector('code')?.innerText.trim() ?? '',
  })),
  body: document.body.innerText,
}))()`)

const selectBody = async (client) => {
  const shown = await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.browser-toolbar > button')]
    if (buttons.length < 6) return false
    buttons[5].click()
    return true
  })()`)
  if (!shown) return false
  await sleep(300)
  const selected = await client.evaluate("(() => { const row = document.querySelector('.tree-row.tree-child'); row?.click(); return Boolean(row) })()")
  if (!selected) return false
  await waitFor(() => client.evaluate("Boolean(document.querySelector('.object-card strong'))"), 'body properties', 5000)
  return true
}

const readBodyName = async (client) => client.evaluate(`(() => ({
  card: document.querySelector('.object-card strong')?.innerText.trim() ?? '',
  input: document.querySelector('.property-section .property-name-input')?.value ?? '',
}))()`)

const killTree = (child) => {
  if (!child) return
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* already gone */ }
  } else {
    try { child.kill('SIGTERM') } catch { /* already gone */ }
  }
}

const readErrors = async (client) => {
  const errors = await client.evaluate('(window.__i18nErrors || []).slice()')
  return errors.filter((message) => !NOISE.test(message))
}

let vite
let chrome
let client
let profile
try {
  const chromePath = findChrome()
  if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH to the browser executable.')

  vite = spawn(process.execPath, [
    join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    '--config', 'vite.harness.config.ts',
    '--port', String(vitePort),
    '--strictPort',
  ], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
  vite.stdout.on('data', (chunk) => log('[vite]', String(chunk).trim().slice(0, 180)))
  vite.stderr.on('data', (chunk) => log('[vite!]', String(chunk).trim().slice(0, 180)))
  await waitForServer(`http://localhost:${vitePort}/_app-harness.html`)

  profile = mkdtempSync(join(tmpdir(), 'symcad-browser-i18n-'))
  chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--window-size=1600,1000',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${debugPort}`,
    `http://localhost:${vitePort}/_app-harness.html`,
  ], { stdio: ['ignore', 'pipe', 'pipe'] })
  chrome.stderr.on('data', (chunk) => {
    const text = String(chunk).trim()
    if (text && !/DevTools listening/.test(text)) log('[chrome!]', text.slice(0, 180))
  })

  client = await connect(debugPort)
  log('attached', client.url)
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready', 120000)
  } catch (error) {
    log('page text', JSON.stringify(await client.evaluate('document.body.innerText.slice(0, 1200)')))
    log('page html', JSON.stringify(await client.evaluate('document.documentElement.outerHTML.slice(0, 1200)')))
    throw error
  }

  for (const language of LANGUAGES) {
    try {
      await setLanguage(client, language)
      await installErrorCapture(client)
      await enterWorkspace(client, language)

      const info = await readDefaultName(client)
      const bodyName = info.rows.find((row) => row.value === DEFAULT_NAMES[language])?.value ?? ''
      check(bodyName === DEFAULT_NAMES[language], `${language}: default part name in the document properties`, info.rows)

      const bodySelected = await selectBody(client)
      check(bodySelected, `${language}: body can be selected`)
      if (bodySelected) {
        const body = await readBodyName(client)
        check(body.card === DEFAULT_NAMES[language], `${language}: default part name in the object card`, body.card)
        check(body.input === DEFAULT_NAMES[language], `${language}: default part name in the name field`, body.input)
      }

      const results = await client.evaluate('window.__symcadRunSelfTests()')
      check(Array.isArray(results) && results.length === SELF_TEST_TOTAL, `${language}: ${SELF_TEST_TOTAL} self-tests ran`, Array.isArray(results) ? results.length : results)
      const failed = Array.isArray(results) ? results.filter((result) => !result.ok) : []
      check(failed.length === 0, `${language}: all self-tests pass`, failed.slice(0, 3))

      const after = await readDefaultName(client)
      check(!RAW_KEY.test(after.body), `${language}: no raw translation keys`, (after.body.match(RAW_KEY) ?? [''])[0])
      check(!/\b(?:undefined|NaN)\b/.test(after.body), `${language}: no undefined or NaN`)
      check(!/\{\{[^}]+\}\}/.test(after.body), `${language}: no empty placeholders`, (after.body.match(/\{\{[^}]+\}\}/) ?? [''])[0])

      const errors = await readErrors(client)
      check(errors.length === 0, `${language}: no console errors`, errors.slice(0, 3))
      log('language done', language)
    } catch (error) {
      check(false, `${language}: browser check failed`, String(error?.stack ?? error).slice(0, 700))
    }
  }
} catch (error) {
  check(false, 'browser harness failed', String(error?.stack ?? error).slice(0, 1000))
} finally {
  try { client?.close() } catch { /* ignore */ }
  killTree(chrome)
  killTree(vite)
  if (profile) {
    try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome may still hold a file */ }
  }
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
process.exit(failures.length ? 1 : 0)
