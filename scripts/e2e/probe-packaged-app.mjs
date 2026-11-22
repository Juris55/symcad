import { spawn } from 'node:child_process'
import { connect } from './cdp.mjs'
import { log } from './lib.mjs'

/** Start a packaged Windows build (unpacked or portable) and prove the renderer loads. */
const exe = process.argv[3] ?? 'dist/win-unpacked/SymCad.exe'
const port = Number(process.argv[2] ?? 9890)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const child = spawn(exe, ['--no-sandbox', `--remote-debugging-port=${port}`], { stdio: ['ignore', 'pipe', 'pipe'] })
child.stdout.on('data', (chunk) => log('[packaged]', String(chunk).trim().slice(0, 160)))
child.stderr.on('data', (chunk) => log('[packaged!]', String(chunk).trim().slice(0, 160)))
try {
  const client = await connect(port)
  await sleep(1500)
  const ready = await client.evaluate('document.body.innerText.length')
  const version = await client.evaluate("window.symcad.getAppVersion()")
  const title = await client.evaluate("document.title")
  log('packaged app', JSON.stringify({ ready, version, title }))
  if (version !== '0.13.72') throw new Error(`unexpected version ${version}`)
  if (Number(ready) < 200) throw new Error('renderer did not paint')
  child.kill()
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  child.kill()
  process.exit(1)
}
