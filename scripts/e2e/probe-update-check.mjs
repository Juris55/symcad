import { createServer } from 'node:http'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The update check reads a JSON manifest (or a GitHub release feed) in the main
 * process and the settings page shows: newer version + notes, up to date, or a
 * clear error. Tested against a local HTTP server so it works offline.
 */
const port = Number(process.argv[2] ?? 9860)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let manifest = { version: '0.99.0', url: 'https://example.com/symcad-0.99.0.exe', notes: 'New hole tools and faster booleans.' }
const feedPort = port + 7
const server = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(JSON.stringify(manifest))
})

const shot = async (name) => {
  await sleep(400)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const clickText = (selector, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((node) => re.test((node.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const status = () => client.evaluate(`(() => {
  const node = document.querySelector('[data-update-status]')
  return node ? { kind: node.getAttribute('data-update-status'), text: (node.innerText || '').trim() } : null
})()`)

try {
  await new Promise((resolve) => server.listen(feedPort, '127.0.0.1', resolve))
  const one = await launch(port, 'update-check')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(2200)

  // Open Settings → Updates from the command palette (also proves the search).
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(() => exists('.command-palette'), 'palette', 8000)
  await sleep(300)
  await client.evaluate(`(() => {
    const input = document.querySelector('.command-palette header input')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, 'atjaunin')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(500)
  if (!(await clickText('.command-palette .palette-row', 'atjaunin'))) throw new Error('no update settings entry in the palette')
  await waitFor(() => exists('.settings-modal'), 'settings', 10000)
  await sleep(700)
  const nav = await client.evaluate(`(() => [...document.querySelectorAll('.settings-nav button')].map((b) => (b.innerText || '').trim()))()`)
  log('settings sections', JSON.stringify(nav))
  if (!nav.some((label) => /atjaunin|update/i.test(label))) throw new Error('the update section is missing')
  const versionText = await client.evaluate("(document.querySelector('[data-current-version]')?.innerText || '').trim()")
  log('version line', versionText)
  if (!versionText.includes('0.13.72')) throw new Error(`the version line is wrong: ${versionText}`)

  const setFeed = async (value) => {
    await client.evaluate(`(() => {
      const input = document.querySelector('.settings-modal input.su-text')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, ${JSON.stringify(value)})
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(300)
  }
  const check = async () => {
    if (!(await clickText('.settings-modal .su-button', 'Pārbaudīt atjauninājumus|Check for updates'))) throw new Error('no check button')
    await waitFor(async () => {
      const current = await status()
      return current && current.kind !== null
    }, 'update status', 20000)
    await sleep(400)
    return status()
  }

  await setFeed(`http://127.0.0.1:${feedPort}/latest.json`)
  const newer = await check()
  log('newer', JSON.stringify(newer))
  if (newer.kind !== 'available' || !newer.text.includes('0.99.0')) throw new Error(`newer version not detected: ${JSON.stringify(newer)}`)
  const notes = await client.evaluate("(document.querySelector('.upd-notes')?.innerText || '').trim()")
  log('notes', notes.slice(0, 60))
  if (!/faster booleans/i.test(notes)) throw new Error('release notes are missing')
  await shot('updates-newer.png')

  manifest = { version: '0.13.72', url: 'https://example.com/symcad-0.13.72.exe', notes: '' }
  const current = await check()
  log('current', JSON.stringify(current))
  if (current.kind !== 'current') throw new Error(`up-to-date state wrong: ${JSON.stringify(current)}`)

  await setFeed('https://127.0.0.1:1/does-not-exist.json')
  const failed = await check()
  log('failed', JSON.stringify(failed))
  if (failed.kind !== 'error') throw new Error(`error state wrong: ${JSON.stringify(failed)}`)

  // Advanced → diagnostics report for beta support.
  if (!(await clickText('.settings-nav button', 'Papildu|Advanced'))) throw new Error('no advanced section')
  await sleep(500)
  const diag = await client.evaluate("(document.querySelector('[data-diagnostics]')?.innerText || '').trim()")
  log('diagnostics', diag.slice(0, 120))
  if (!diag.includes('0.13.72')) throw new Error('the diagnostics report has no version')
  if (!/platform:/i.test(diag)) throw new Error('the diagnostics report has no platform line')

  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  server.close()
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  server.close()
  process.exit(1)
}

