import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { connect } from './cdp.mjs'
import { log } from './lib.mjs'

/** Packaged build must carry the automatic update code and read the real feed. */
const exe = process.argv[2] ?? 'dist70/SymCad-0.13.70-portable-x64.exe'
const port = Number(process.argv[3] ?? 9895)
const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms))
const profile = resolve('.tmp/e2e/profile-packed-update')
mkdirSync(profile, { recursive: true })
const env = { ...process.env, SYMCAD_PROFILE_DIR: profile, SYMCAD_UPDATE_FEED: 'github:Juris55/symcad-downloads', SYMCAD_NO_BROWSER: '1', SYMCAD_NO_RESTART_PROMPT: '1' }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(exe, ['--no-sandbox', `--remote-debugging-port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'], env })
child.stdout.on('data', (chunk) => log('[packed]', String(chunk).trim().slice(0, 160)))
child.stderr.on('data', (chunk) => log('[packed!]', String(chunk).trim().slice(0, 160)))
let failed = true
try {
  const client = await connect(port)
  await sleep(1200)
  const version = await client.evaluate('window.symcad.getAppVersion()')
  log('version', version)
  if (version !== '0.13.70') throw new Error(`unexpected version ${version}`)
  const state = await client.evaluate('window.symcad.getUpdateState()')
  log('initial update state', JSON.stringify(state))
  let latest = state
  for (let i = 0; i < 40 && (!latest || !['current', 'available', 'ready', 'error'].includes(latest.kind)); i += 1) {
    await sleep(1000)
    latest = await client.evaluate('window.symcad.getUpdateState()')
  }
  log('final update state', JSON.stringify(latest))
  if (latest?.kind !== 'current') throw new Error(`expected current, got ${JSON.stringify(latest)}`)
  failed = false
} catch (error) {
  log('FAIL', String(error))
} finally {
  child.kill()
}
process.exit(failed ? 1 : 0)
