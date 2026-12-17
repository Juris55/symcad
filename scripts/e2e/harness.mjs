// Shared launcher for browser audit scripts: starts Vite with the harness page,
// starts headless Chrome, connects CDP and cleans both up on close.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from './cdp.mjs'
import { log, root } from './lib.mjs'

export const findChrome = () => [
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
  if (!child?.pid) return
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch { /* gone */ }
  } else { try { child.kill('SIGTERM') } catch { /* gone */ } }
}

const waitFor = async (test, timeoutMs) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try { if (await test()) return true } catch { /* page reloading */ }
    await sleep(200)
  }
  return false
}

export async function startHarness({ prefix = 'symcad-audit', windowSize = '1600,1000', readyTimeoutMs = 120000, logPrefix = '' } = {}) {
  const chromePath = findChrome()
  if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH.')
  const vitePort = Number(process.env.SYMCAD_HARNESS_PORT ?? 5400 + (process.pid % 250))
  const debugPort = Number(process.env.SYMCAD_CDP_PORT ?? 9600 + (process.pid % 250))
  const url = `http://localhost:${vitePort}/_app-harness.html`
  let vite
  let chrome
  let profile
  let client
  const close = () => {
    try { client?.close() } catch { /* ignore */ }
    killTree(chrome)
    killTree(vite)
    if (profile) { try { rmSync(profile, { recursive: true, force: true }) } catch { /* Chrome may lock a file */ } }
  }
  try {
    vite = spawn(process.execPath, [
      join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
      '--config', 'vite.harness.config.ts', '--port', String(vitePort), '--strictPort',
    ], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] })
    vite.stdout.on('data', (chunk) => log(`${logPrefix}[vite]`, String(chunk).trim().slice(0, 160)))
    vite.stderr.on('data', (chunk) => log(`${logPrefix}[vite!]`, String(chunk).trim().slice(0, 160)))
    await waitForServer(url)

    profile = mkdtempSync(join(tmpdir(), `${prefix}-`))
    chrome = spawn(chromePath, [
      '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--disable-component-update', '--disable-sync', '--metrics-recording-only', '--mute-audio',
      `--window-size=${windowSize}`, `--user-data-dir=${profile}`, `--remote-debugging-port=${debugPort}`, url,
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
    chrome.stderr.on('data', (chunk) => {
      const text = String(chunk).trim()
      if (text && !/DevTools listening/.test(text)) log(`${logPrefix}[chrome!]`, text.slice(0, 160))
    })
    client = await connect(debugPort)
    log('attached', client.url)
    const ready = async () => (await client.evaluate('document.body.innerText.length')) > 200
    if (!(await waitFor(ready, readyTimeoutMs))) {
      await client.send('Page.reload', { ignoreCache: true })
      await sleep(1500)
      if (!(await waitFor(ready, readyTimeoutMs))) throw new Error('timeout: app ready')
    }
    return { client, ev: (expr) => client.evaluate(expr), url: client.url, close }
  } catch (error) {
    close()
    throw error
  }
}
