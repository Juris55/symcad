import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect } from './cdp.mjs'
import { log, outDir, waitFor } from './lib.mjs'

/**
 * The same browser check as furniture-sliding-check.mjs, but against the
 * packaged build under %LOCALAPPDATA%\Programs\SymCad instead of the electron
 * dev binary: it proves what the shop actually starts from the desktop icon.
 */
const exe = join(process.env.LOCALAPPDATA, 'Programs', 'SymCad', 'SymCad.exe')
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13640 + (process.pid % 200))
const dir = join(outDir, 'furniture-installed')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const killInstalled = () => {
  const script = `Get-CimInstance Win32_Process -Filter "Name='SymCad.exe'" | Where-Object { $_.CommandLine -like '*--remote-debugging-port=${port}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }`
  try { execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true }) } catch { /* ignore */ }
}

const setValue = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const shot = async (client, selector, file) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, Math.round(box.x)), y: Math.max(0, Math.round(box.y)), width: Math.round(box.width), height: Math.round(box.height) }
  })()`)
  if (!rect || rect.width < 80) return false
  await sleep(1000)
  const image = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1.4 },
  })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
  return true
}

const main = async () => {
  killInstalled()
  await sleep(500)
  const profile = join(outDir, 'profile-installed')
  const data = join(outDir, 'data-installed')
  mkdirSync(profile, { recursive: true })
  mkdirSync(data, { recursive: true })
  const env = { ...process.env, SYMCAD_PROFILE_DIR: profile, SYMCAD_DATA_DIR: data, SYMCAD_NO_RESTART_PROMPT: '1' }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(exe, ['--no-sandbox', `--remote-debugging-port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'], env })
  child.stdout.on('data', (chunk) => log('[installed]', String(chunk).trim().slice(0, 160)))
  child.stderr.on('data', (chunk) => { const text = String(chunk).trim(); if (text) log('[installed!]', text.slice(0, 200)) })
  const client = await connect(port)
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(1000)
    record('installed app shows the editor', true)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog', 30000)
    await sleep(800)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
    await setValue(client, '[data-catalog-section]', 'bedroom')
    await sleep(600)
    await setValue(client, '[data-catalog-search]', 'Kumode 1400')
    await sleep(800)
    const opened = await client.evaluate(`(() => {
      const row = document.querySelector('[data-catalog-open-row="dresser"]')
      if (!row) return false
      row.click()
      return true
    })()`)
    record('opens Kumode 1400 from the catalogue', opened)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'inspect', 30000)
    await sleep(1500)
    await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'installed-dresser.png')
    const drop = await client.evaluate(`(() => {
      const el = document.querySelector('[data-drawer-handle-drop]')
      return el ? { value: el.value, min: el.min, max: el.max } : null
    })()`)
    record('drawer handle drop control is present', Boolean(drop), JSON.stringify(drop))
    const handleRows = await client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').split('\\n').filter((line) => /roktur/i.test(line)).slice(0, 3))()`)
    log('handle rows', JSON.stringify(handleRows))
    if (drop) {
      await setValue(client, '[data-drawer-handle-drop]', 70)
      await sleep(1800)
      await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'installed-dresser-drop-70.png')
      const after = await client.evaluate(`document.querySelector('[data-drawer-handle-drop]')?.value`)
      record('drop takes the new value', String(after) === '70', String(after))
    }

    // Pulls on doors can be measured in from the left or right side.
    const sideControl = await client.evaluate(`(() => {
      const side = document.querySelector('[data-handle-side]')
      const offset = document.querySelector('[data-handle-side-offset]')
      return side && offset ? { side: side.value, offset: offset.value } : null
    })()`)
    record('handle side control is present', Boolean(sideControl), JSON.stringify(sideControl))
    if (sideControl) {
      await setValue(client, '[data-handle-side]', 'left')
      await setValue(client, '[data-handle-side-offset]', 110)
      const moved = await client.evaluate(`(() => ({
        side: document.querySelector('[data-handle-side]')?.value,
        offset: document.querySelector('[data-handle-side-offset]')?.value,
      }))()`)
      record('side distance takes the new value', moved.side === 'left' && moved.offset === '110', JSON.stringify(moved))
      await setValue(client, '[data-handle-side]', 'auto')
      await setValue(client, '[data-handle-side-offset]', 0)
    }

    // The sliding cabinet: the bill must carry the whole Häfele set.
    await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
    await setValue(client, '[data-catalog-section]', 'wardrobes')
    await sleep(600)
    await setValue(client, '[data-catalog-search]', 'Skapis 1200')
    await sleep(800)
    const sliding = await client.evaluate(`(() => {
      const row = document.querySelector('[data-catalog-open-row="sliding-door-cabinet"]')
      if (!row) return false
      row.click()
      return true
    })()`)
    record('opens Skapis 1200 — bīdāmās durvis', sliding)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'sliding inspect', 30000)
    await sleep(1500)
    await shot(client, '[data-furniture-inspect] [data-preview-canvas]', 'installed-sliding-cabinet.png')
    const bill = await client.evaluate(`(() => (document.querySelector('[data-hardware-list]')?.innerText || '').replace(/\\s+/g, ' '))()`)
    record('bill has the Häfele top fixators', /fiksator/i.test(bill))
    record('bill has the Häfele bottom rollers', /rullīt/i.test(bill))
    record('bill has the 3 m guide', /vadotne/i.test(bill))
  } finally {
    client.close()
    killInstalled()
  }
  const failed = checks.filter((entry) => !entry.ok)
  log('done', `${checks.length - failed.length}/${checks.length}`, dir)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => { log('FATAL', error?.stack || String(error)); killInstalled(); process.exitCode = 1 })
