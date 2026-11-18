import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, readdirSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { connect } from './cdp.mjs'
import { root, outDir, log } from './lib.mjs'

/**
 * Launch the real portable build from dist/, not win-unpacked and not the dev
 * Electron. It must start, open "Report a problem", and write the bundle into
 * its own data folder (the profile passed in SYMCAD_PROFILE_DIR here), which
 * for a portable launch is the packaged app's userData.
 */
const EXE = join(root, 'dist', 'SymCad-0.13.69-portable-x64.exe')
const PORT = 9884
const RELAY_PORT = 9877
const profile = join(outDir, 'profile-portable')
const reports = join(profile, 'problem-reports')
mkdirSync(profile, { recursive: true })
rmSync(reports, { recursive: true, force: true })

const failures = []
const check = (label, ok, detail = '') => {
  if (ok) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

// Stand-in for the relay: records what the packaged app posts and answers with
// the delivery contract, so no message can reach the real mailbox.
const received = []
const relay = createServer((req, res) => {
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('end', () => {
    received.push({ url: req.url, type: req.headers['content-type'] ?? '', body: Buffer.concat(chunks).toString('latin1') })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ success: 'true', message: 'ok' }))
  })
})
await new Promise((resolve) => relay.listen(RELAY_PORT, '127.0.0.1', resolve))

const temp = join(outDir, 'temp-portable')
mkdirSync(temp, { recursive: true })
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
// Git Bash exports TEMP=/tmp, a POSIX path the NSIS portable stub cannot
// extract into (it answers "Error writing temporary file"). Give it a real
// Windows folder, otherwise a shell artifact would look like an app failure.
env.TEMP = temp
env.TMP = temp
env.SYMCAD_PROFILE_DIR = profile
env.SYMCAD_NO_RESTART_PROMPT = '1'
env.SYMCAD_REPORT_ENDPOINT = `http://127.0.0.1:${RELAY_PORT}/report`

const child = spawn(EXE, ['--no-sandbox', `--remote-debugging-port=${PORT}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env })
child.stdout.on('data', (chunk) => log('[portable]', String(chunk).trim().slice(0, 160)))
child.stderr.on('data', (chunk) => log('[portable!]', String(chunk).trim().slice(0, 200)))

let client
try {
  check('portable executable exists', existsSync(EXE), EXE)
  client = await connect(PORT)
  const deadline = Date.now() + 45000
  while (Date.now() < deadline) {
    if (await client.evaluate('document.body.innerText.length').catch(() => 0) > 200) break
    await sleep(300)
  }
  await sleep(900)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await sleep(2000)
  check('portable build starts in the workspace', !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")))

  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await sleep(900)
  check('report form opens in the portable build', await client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))"))

  const fields = await client.evaluate("['happened','expected','steps','contact'].every((k) => Boolean(document.querySelector(`[data-field=${k}]`)))")
  check('portable form has every field', fields)
  const mailboxHidden = await client.evaluate("!document.body.innerText.includes('symcad24@gmail.com')")
  check('mailbox stays hidden in the portable build', mailboxHidden)

  await client.evaluate(`(() => {
    const el = document.querySelector('[data-field=happened]')
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Portable check: the report form was opened from dist/SymCad-0.13.69-portable-x64.exe.')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)

  // Collect only first: the bundle must be on disk before anything is sent.
  await client.evaluate("document.querySelector('[data-report-collect]')?.click()")
  const collectDeadline = Date.now() + 40000
  while (Date.now() < collectDeadline) {
    if (await client.evaluate("Boolean(document.querySelector('[data-report-result]'))")) break
    await sleep(300)
  }
  await sleep(400)
  const folder = await client.evaluate("document.querySelector('.report-result-actions code')?.textContent ?? ''")
  log('folder', folder)
  check('portable build reports the bundle folder', Boolean(folder), folder)
  check('bundle lands under the profile problem-reports folder', folder.startsWith(reports), `${folder} !startswith ${reports}`)
  check('data never goes to the real AppData profile', !/AppData/i.test(folder), folder)

  const files = existsSync(folder) ? readdirSync(folder) : []
  log('files', JSON.stringify(files))
  check('report.txt written by the portable build', files.includes('report.txt'))
  check('report.json written by the portable build', files.includes('report.json'))
  check('machine info written by the portable build', files.includes('machine-info.txt'))
  check('window screenshot written by the portable build', files.includes('window.png'))
  const text = files.includes('report.txt') ? readFileSync(join(folder, 'report.txt'), 'utf8') : ''
  check('report says it came from the packaged build', text.includes('Packaged build: yes'), text.slice(0, 400))
  check('report carries the typed text', text.includes('dist/SymCad-0.13.69-portable-x64.exe'))

  // Now send to the stub relay: the packaged binary must deliver and say so.
  await client.evaluate("document.querySelector('[data-report-send]')?.click()")
  const sendDeadline = Date.now() + 45000
  while (Date.now() < sendDeadline) {
    if (await client.evaluate("Boolean(document.querySelector('[data-report-result=\"sent\"], [data-report-result=\"unsent\"]'))")) break
    await sleep(300)
  }
  await sleep(400)
  const outcome = await client.evaluate("document.querySelector('[data-report-result]')?.getAttribute('data-delivery') ?? ''")
  log('delivery', outcome, 'relay posts', received.length)
  check('portable build delivers through the configured relay', outcome === 'sent', outcome)
  check('relay received one multipart report', received.length >= 1 && /multipart\/form-data/i.test(received[0]?.type ?? ''))
  check('relay body carries the subject and message', /_subject/.test(received[0]?.body ?? '') && /portable-x64\.exe/.test(received[0]?.body ?? ''))
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  try { client?.close() } catch { /* ignore */ }
  try {
    execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'SymCad.exe' -or $_.Name -like 'SymCad-*-portable-*.exe') -and $_.CommandLine -like '*--remote-debugging-port=${PORT}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { windowsHide: true })
  } catch { /* ignore */ }
  try { child.kill() } catch { /* ignore */ }
  relay.close()
  await sleep(500)
}

log(failures.length ? `RESULT FAIL ${failures.length}: ${failures.join(' | ')}` : 'RESULT PASS portable report')
process.exitCode = failures.length ? 1 : 0
