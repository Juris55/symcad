import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { connect } from './cdp.mjs'
import { root, log } from './lib.mjs'

/**
 * Smoke test of the packaged program in dist/win-unpacked: it must start and
 * the new problem-report form must open in the built copy, not only in dev.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const profile = join(root, '.tmp', 'e2e', 'profile-packaged')
const data = join(root, '.tmp', 'e2e', 'data-packaged')
mkdirSync(profile, { recursive: true })
mkdirSync(data, { recursive: true })
const env = { ...process.env, SYMCAD_PROFILE_DIR: profile, SYMCAD_DATA_DIR: data, SYMCAD_NO_RESTART_PROMPT: '1' }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(join(root, 'dist', 'win-unpacked', 'SymCad.exe'), ['--no-sandbox', '--remote-debugging-port=9882'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env })
child.stdout.on('data', (chunk) => log('[packaged]', String(chunk).trim().slice(0, 160)))
child.stderr.on('data', (chunk) => log('[packaged!]', String(chunk).trim().slice(0, 200)))

let failures = 0
const check = (label, ok, detail = '') => {
  if (ok) log('PASS', label)
  else { failures += 1; log('FAIL', label, detail) }
}

try {
  const client = await connect(9882)
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    const length = await client.evaluate('document.body.innerText.length').catch(() => 0)
    if (length > 200) break
    await sleep(300)
  }
  await sleep(900)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await sleep(1500)
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await sleep(800)
  const open = await client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))")
  check('packaged build starts and opens the report form', open)
  const fields = await client.evaluate("['happened','expected','steps','contact'].every((k) => Boolean(document.querySelector(`[data-field=${k}]`)))")
  check('packaged build has every report field', fields)
  const version = await client.evaluate("document.querySelector('.quick-menu-foot')?.innerText ?? document.body.innerText.match(/0\\.13\\.\\d+/)?.[0] ?? ''")
  log('version text', version)
  await client.evaluate("document.querySelector('[data-report-dialog] .settings-close')?.click()")
} catch (error) {
  failures += 1
  log('ERROR', error?.stack ?? String(error))
} finally {
  try { spawn('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='SymCad.exe'\" | Where-Object { $_.CommandLine -like '*--remote-debugging-port=9882*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { windowsHide: true }) } catch { /* ignore */ }
  await sleep(500)
}

log(failures ? `RESULT FAIL ${failures}` : 'RESULT PASS packaged smoke')
process.exitCode = failures ? 1 : 0
