import { createServer } from 'node:http'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { log, launch, waitFor, exitChild, killApp, outDir } from './lib.mjs'

/**
 * Automatic updates.
 *
 * Part 1: a local manifest offers 9.9.9 with a fake Windows EXE. The background
 * pass must notice it, download the file and put the banner into "ready".
 *
 * Part 2: the real public feed (github:Juris55/symcad-downloads) must answer
 * with 0.13.71 and list the six file names the website links rely on.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PORT = 9893
const MANIFEST_PORT = 9893
const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}
const exeName = 'SymCad-9.9.9-portable-x64.exe'
const exeBytes = Buffer.alloc(1024 * 1024, 0x4d)

const server = createServer((request, response) => {
  if (request.url === '/manifest.json') {
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({
      version: '9.9.9',
      url: `http://127.0.0.1:${MANIFEST_PORT}/${exeName}`,
      notes: 'E2E automatic update',
      assets: [{ name: exeName, url: `http://127.0.0.1:${MANIFEST_PORT}/${exeName}`, size: exeBytes.length }],
    }))
    return
  }
  if (request.url === `/${exeName}`) {
    response.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': exeBytes.length })
    response.end(exeBytes)
    return
  }
  response.writeHead(404)
  response.end('not found')
})
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))
log('update server', `listening on ${PORT}`)

let child
let client
try {
  process.env.SYMCAD_UPDATE_FEED = `http://127.0.0.1:${MANIFEST_PORT}/manifest.json`
  process.env.SYMCAD_NO_BROWSER = '1'
  const started = await launch(9993, 'update-auto')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')

  const state = await waitFor(async () => {
    const value = await client.evaluate('window.symcad.getUpdateState()')
    return value && value.kind === 'ready' ? value : null
  }, 'update ready', 90000)
  log('update state', JSON.stringify(state))
  check('background pass found the newer version', state?.version === '9.9.9', state?.version)
  check('picked the Windows EXE for this machine', state?.assetName === exeName, state?.assetName)
  const file = state?.filePath ?? ''
  check('downloaded file exists', Boolean(file) && existsSync(file), file)
  check('downloaded file has the published bytes', Boolean(file) && existsSync(file) && statSync(file).size === exeBytes.length, Boolean(file) && existsSync(file) ? String(statSync(file).size) : 'missing')
  check('downloaded into the profile updates folder', /updates[\\/]/i.test(file), file)
  const banner = await client.evaluate("document.querySelector('[data-update-banner]')?.getAttribute('data-update-banner')")
  check('banner offers the restart', banner === 'ready', String(banner))
  const bannerText = await client.evaluate("document.querySelector('[data-update-banner]')?.innerText ?? ''")
  log('banner', JSON.stringify(bannerText))
  check('banner names the version', /9\.9\.9/.test(bannerText), bannerText)

  killApp(9993)
  await exitChild(child)
  child = null

  // Part 2: the real public feed.
  process.env.SYMCAD_UPDATE_FEED = 'github:Juris55/symcad-downloads'
  const second = await launch(9994, 'update-real')
  child = second.child
  client = second.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready 2')
  const result = await client.evaluate("window.symcad.checkForUpdates('github:Juris55/symcad-downloads')")
  log('real feed', JSON.stringify({ ok: result?.ok, latest: result?.latest, current: result?.current, error: result?.error, asset: result?.asset?.name, assets: result?.assets?.map((entry) => entry.name) }))
  check('public feed answers', result?.ok === true, result?.error)
  check('public feed advertises 0.13.71', result?.latest === '0.13.71', result?.latest)
  check('this build is the advertised version', result?.current === '0.13.71', result?.current)
  check('Windows asset is the portable EXE', result?.asset?.name === 'SymCad-0.13.71-portable-x64.exe', result?.asset?.name)
  const names = result?.assets?.map((entry) => entry.name) ?? []
  for (const name of [
    'SymCad-0.13.71-portable-x64.exe',
    'SymCad-0.13.71-win.zip',
    'SymCad-0.13.71-x86_64.AppImage',
    'SymCad-0.13.71-amd64.deb',
    'SymCad-0.13.71-arm64.dmg',
    'SymCad-0.13.71-x64.dmg',
  ]) check(`release keeps ${name}`, names.includes(name), JSON.stringify(names))

  const autoState = await waitFor(async () => {
    const value = await client.evaluate('window.symcad.getUpdateState()')
    return value && value.kind === 'current' ? value : null
  }, 'automatic current state', 90000)
  check('automatic pass reports this version as current', autoState?.kind === 'current', JSON.stringify(autoState))
  check('no banner is shown when up to date', (await client.evaluate("Boolean(document.querySelector('[data-update-banner]'))")) === false)
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  server.close()
  if (child) { killApp(9994); killApp(9993); await exitChild(child) }
}

if (failures.length) {
  log(`RESULT FAIL ${failures.length}: ${failures.join(' | ')}`)
  process.exitCode = 1
} else {
  log('RESULT PASS automatic updates', outDir)
}
