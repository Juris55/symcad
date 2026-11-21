import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { connect } from './cdp.mjs'
import { log } from './lib.mjs'

/** Real 0.13.70 -> 0.13.71 automatic update from the public release. */
const exe = resolve('dist70/SymCad-0.13.70-portable-x64.exe')
const port = Number(process.argv[2] ?? 9905)
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
const profile = resolve('.tmp/e2e/profile-070-update')
mkdirSync(profile, { recursive: true })
const env = {
  ...process.env,
  SYMCAD_PROFILE_DIR: profile,
  SYMCAD_UPDATE_FEED: 'github:Juris55/symcad-downloads',
  SYMCAD_NO_RESTART_PROMPT: '1',
  SYMCAD_NO_BROWSER: '1',
}
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(exe, ['--no-sandbox', `--remote-debugging-port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'], env })
child.stdout.on('data', (chunk) => log('[old]', String(chunk).trim().slice(0, 160)))
child.stderr.on('data', (chunk) => log('[old!]', String(chunk).trim().slice(0, 160)))
let failed = true
try {
  const client = await connect(port)
  await sleep(1200)
  const version = await client.evaluate('window.symcad.getAppVersion()')
  log('old version', version)
  if (version !== '0.13.70') throw new Error(`expected 0.13.70, got ${version}`)
  const deadline = Date.now() + 5 * 60 * 1000
  let state = null
  while (Date.now() < deadline) {
    state = await client.evaluate('window.symcad.getUpdateState()')
    if (state?.kind === 'ready' || state?.kind === 'error') break
    await sleep(2000)
  }
  log('update state', JSON.stringify(state))
  if (state?.kind !== 'ready') throw new Error(`expected ready, got ${JSON.stringify(state)}`)
  if (state.version !== '0.13.71') throw new Error(`wrong version ${state.version}`)
  if (!existsSync(state.filePath)) throw new Error('downloaded file missing')
  const size = statSync(state.filePath).size
  log('downloaded', state.filePath, size)
  if (size < 100 * 1024 * 1024) throw new Error(`file too small: ${size}`)
  failed = false
} catch (error) {
  log('FAIL', String(error))
} finally {
  child.kill()
}
process.exit(failed ? 1 : 0)
