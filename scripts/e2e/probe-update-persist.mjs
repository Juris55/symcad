/**
 * End-to-end proof that an automatic update survives a restart.
 *
 * A copy of the built 0.13.73 app is installed into .tmp/update-persist/install.
 * A local feed offers "0.13.73" as a ZIP that contains the same app plus a
 * marker file. The app downloads it, installs it, the helper replaces the
 * install folder, and a fresh start must still be 0.13.73 with the marker on
 * disk. If the old temporary-relaunch bug came back, the marker would be
 * missing and the folder would still be the old copy.
 *
 *   node scripts/e2e/probe-update-persist.mjs
 */
import { createServer } from 'node:http'
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createReadStream } from 'node:fs'
import { join, resolve } from 'node:path'
import { connect } from './cdp.mjs'

const root = resolve('.')
const work = join(root, '.tmp', 'update-persist')
const install = join(work, 'install')
const payload = join(work, 'payload')
const zip = join(work, 'update.zip')
const profile = join(work, 'profile')
const marker = 'UPDATE_MARKER_071.txt'
const appSource = join(root, 'dist', 'win-unpacked')
const sevenZip = join(process.env.LOCALAPPDATA ?? '', 'electron-builder', 'Cache', '7zip@1.0.0', '7zip-win-x64-a34pt', 'bin', '7za.exe')
const feedPort = Number(process.argv[2] ?? 9917)
const debugPort = feedPort + 1
const secondPort = feedPort + 2
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts)

function killInstallProcesses() {
  try {
    const script = `Get-CimInstance Win32_Process -Filter "Name='SymCad.exe'" | Where-Object { $_.ExecutablePath -like '${install.replace(/'/g, "''")}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
    execFileSync('powershell', ['-NoProfile', '-Command', script], { windowsHide: true })
  } catch { /* nothing running */ }
}

function installProcessRunning() {
  try {
    const script = `@(Get-CimInstance Win32_Process -Filter "Name='SymCad.exe'" | Where-Object { $_.ExecutablePath -like '${install.replace(/'/g, "''")}*' }).Count`
    const output = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8', windowsHide: true })
    return Number(output.trim()) > 0
  } catch {
    return false
  }
}

async function connectRetry(port, attempts = 6) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await connect(port)
    } catch (error) {
      lastError = error
      await sleep(1500)
    }
  }
  throw lastError
}

let server
try {
  if (!existsSync(appSource)) throw new Error(`missing build: ${appSource}`)
  killInstallProcesses()
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })
  log('copying the built app into a test install folder')
  cpSync(appSource, install, { recursive: true })
  cpSync(appSource, payload, { recursive: true })
  writeFileSync(join(payload, marker), 'the new files reached the install folder\n', 'utf8')
  log('packing a new-version ZIP')
  execFileSync(sevenZip, ['a', '-tzip', '-mx1', zip, '*'], { cwd: payload, windowsHide: true, stdio: 'ignore' })
  rmSync(payload, { recursive: true, force: true })
  const zipSize = statSync(zip).size

  server = createServer((request, response) => {
    if (request.url?.startsWith('/latest.json')) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        version: '0.13.73',
        notes: 'persist test build',
        assets: [{ name: 'SymCad-0.13.73-win.zip', url: `http://127.0.0.1:${feedPort}/update.zip`, size: zipSize }],
      }))
      return
    }
    if (request.url?.startsWith('/update.zip')) {
      response.writeHead(200, { 'content-type': 'application/zip', 'content-length': String(zipSize) })
      createReadStream(zip).pipe(response)
      return
    }
    response.writeHead(404).end()
  })
  await new Promise((resolvePromise) => server.listen(feedPort, '127.0.0.1', resolvePromise))
  log('feed on', feedPort, 'zip', (zipSize / 1048576).toFixed(0), 'MB')

  const env = {
    ...process.env,
    SYMCAD_UPDATE_FEED: `http://127.0.0.1:${feedPort}/latest.json`,
    SYMCAD_PROFILE_DIR: profile,
    SYMCAD_NO_RESTART_PROMPT: '1',
    SYMCAD_NO_BROWSER: '1',
  }
  delete env.ELECTRON_RUN_AS_NODE
  const child = spawn(join(install, 'SymCad.exe'), ['--no-sandbox', `--remote-debugging-port=${debugPort}`], { stdio: ['ignore', 'pipe', 'pipe'], env })
  child.stdout.on('data', (chunk) => log('[app]', String(chunk).trim().slice(0, 160)))
  child.stderr.on('data', (chunk) => log('[app!]', String(chunk).trim().slice(0, 160)))

  const client = await connect(debugPort)
  const version = await client.evaluate('window.symcad.getAppVersion()')
  log('before update version', version)
  if (version !== '0.13.73') throw new Error(`unexpected starting version ${version}`)

  const deadline = Date.now() + 4 * 60 * 1000
  let state = null
  while (Date.now() < deadline) {
    state = await client.evaluate('window.symcad.getUpdateState()')
    if (state?.kind === 'ready') break
    if (state?.kind === 'error') throw new Error(`update error: ${state.error}`)
    await sleep(700)
  }
  log('update state', state?.kind, state?.version ?? '')
  if (state?.kind !== 'ready') throw new Error('the update never became ready')

  log('installing; the app exits and the helper replaces the folder')
  let installResult = null
  try {
    installResult = await client.evaluate('window.symcad.installUpdate()')
  } catch (error) {
    log('install call ended with', String(error?.message ?? error))
  }
  log('install result', JSON.stringify(installResult))
  if (installResult && installResult.ok === false) throw new Error(`installUpdate refused: ${installResult.error}`)
  try { client.close() } catch { /* app exits */ }

  const installDeadline = Date.now() + 3 * 60 * 1000
  while (Date.now() < installDeadline && !existsSync(join(install, marker))) await sleep(500)
  if (!existsSync(join(install, marker))) throw new Error('the marker never appeared: the install folder was not replaced')
  log('marker is on disk in the install folder')
  // The helper starts the new copy right after copying. Wait for it to appear,
  // then stop it so the next launch is not refused by the single-instance lock.
  for (let attempt = 0; attempt < 12; attempt += 1) {
    killInstallProcesses()
    await sleep(500)
    if (!installProcessRunning()) break
  }
  await sleep(800)
  if (installProcessRunning()) throw new Error('the relaunched copy would not stop')

  // Start the same installed copy again, exactly like the user's shortcut.
  const second = spawn(join(install, 'SymCad.exe'), ['--no-sandbox', `--remote-debugging-port=${secondPort}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...env, SYMCAD_NO_UPDATE_CHECK: '1' },
  })
  second.stdout.on('data', (chunk) => log('[restart]', String(chunk).trim().slice(0, 160)))
  second.stderr.on('data', (chunk) => log('[restart!]', String(chunk).trim().slice(0, 160)))
  const again = await connectRetry(secondPort)
  const after = await again.evaluate('window.symcad.getAppVersion()')
  log('after restart version', after)
  const markerText = readFileSync(join(install, marker), 'utf8').trim()
  const asar = statSync(join(install, 'resources', 'app.asar')).size
  await again.evaluate('window.symcad.quitApp()').catch(() => undefined)
  await sleep(500)
  killInstallProcesses()

  const ok = after === '0.13.73' && markerText.includes('install folder')
  console.log('')
  console.log(ok ? 'PASS: the new version and its files stayed on disk after restart' : 'FAIL: the update did not persist')
  console.log(JSON.stringify({ before: version, after, markerText, asar }, null, 1))
  process.exit(ok ? 0 : 1)
} catch (error) {
  console.error('FAIL', String(error?.stack ?? error))
  killInstallProcesses()
  process.exit(1)
} finally {
  if (server) server.close()
}
