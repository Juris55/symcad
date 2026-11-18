import { createServer } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { launch, killApp, log } from './lib.mjs'

/**
 * Settings → Reports must (1) accept a sending address, (2) really post a test
 * message to it, and (3) make "Report a problem" use the same address. The
 * stand-in relay records the multipart bodies, so nothing reaches a mailbox.
 */
const PORT = 9887
const RELAY_PORT = 9886
const received = []
const relay = createServer((req, res) => {
  const chunks = []
  req.on('data', (chunk) => chunks.push(chunk))
  req.on('end', () => {
    received.push({ type: req.headers['content-type'] ?? '', body: Buffer.concat(chunks).toString('latin1') })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ success: true, message: 'ok' }))
  })
})
await new Promise((resolve) => relay.listen(RELAY_PORT, '127.0.0.1', resolve))

const failures = []
const check = (label, ok, detail = '') => {
  if (ok) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

let child
let client
try {
  const launched = await launch(PORT, 'report-settings')
  child = launched.child
  client = launched.client
  await sleep(1200)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await sleep(1500)

  // The workspace footer opens Settings; there is no Ctrl+, shortcut.
  await client.evaluate("document.querySelector('.properties-bottom button')?.click()")
  await sleep(800)
  check('settings dialog opens', await client.evaluate("Boolean(document.querySelector('.settings-modal'))"))

  await client.evaluate("document.querySelector('[data-section=reports]')?.click()")
  await sleep(500)
  const sectionShown = await client.evaluate("Boolean(document.querySelector('[data-section=reports].selected'))")
  check('reports section is available', sectionShown)

  await client.evaluate(`(() => {
    const input = document.querySelector('[data-testid="report-endpoint"]')
    if (!input) return false
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'http://127.0.0.1:${RELAY_PORT}/report')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(300)
  check('sending address accepts a relay URL', await client.evaluate("document.querySelector('[data-testid=\"report-endpoint\"]')?.value === 'http://127.0.0.1:" + RELAY_PORT + "/report'"))

  await client.evaluate(`(() => {
    const button = document.querySelector('[data-report-test-button]')
    button?.click()
    return Boolean(button)
  })()`)
  const deadline = Date.now() + 30000
  while (Date.now() < deadline) {
    if (await client.evaluate("Boolean(document.querySelector('[data-report-test]'))")) break
    await sleep(300)
  }
  const outcome = await client.evaluate("document.querySelector('[data-report-test]')?.getAttribute('data-report-test') ?? ''")
  log('test outcome', outcome, 'relay posts', received.length)
  check('test delivery reports success from the relay', outcome === 'sent', outcome)
  check('relay received the test message', received.length >= 1 && /multipart\/form-data/i.test(received[0]?.type ?? ''))

  await client.evaluate("document.querySelector('.settings-modal header button')?.click()")
  await sleep(400)
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await sleep(900)
  await client.evaluate(`(() => {
    const el = document.querySelector('[data-field=happened]')
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Settings endpoint check')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await client.evaluate("document.querySelector('[data-report-send]')?.click()")
  const sendDeadline = Date.now() + 40000
  while (Date.now() < sendDeadline) {
    if (await client.evaluate("Boolean(document.querySelector('[data-report-result]'))")) break
    await sleep(300)
  }
  const delivery = await client.evaluate("document.querySelector('[data-report-result]')?.getAttribute('data-delivery') ?? ''")
  log('report delivery', delivery, 'relay posts', received.length)
  check('report form sends through the configured address', delivery === 'sent', delivery)
  check('report body carries the typed text', /Settings endpoint check/.test(received.at(-1)?.body ?? ''))
  check('saved bundle is still written', await client.evaluate("Boolean(document.querySelector('.report-result-actions code'))"))
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  try { client?.close() } catch { /* ignore */ }
  killApp(PORT)
  try { child?.kill() } catch { /* ignore */ }
  relay.close()
  await sleep(500)
}

log(failures.length ? `RESULT FAIL ${failures.length}: ${failures.join(' | ')}` : 'RESULT PASS report settings')
process.exitCode = failures.length ? 1 : 0
