import { createServer } from 'node:http'
import { log, launch, waitFor, exitChild, killApp } from './lib.mjs'

/**
 * "Report a problem" → e-mail delivery.
 *
 * Part 1 proves the whole send path against a local relay that accepts the
 * message: the form must report `sent`, and the relay must receive the fields
 * and the attachments as a real multipart post.
 *
 * Part 2 sends through the built-in relay (support@symcad.id.lv) and prints the
 * delivery the program really got, so a failed mailbox never looks delivered.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PORT = 9881
const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

/** Relay that records what the program actually posted. */
const received = []
const server = createServer((request, response) => {
  const chunks = []
  request.on('data', (chunk) => chunks.push(chunk))
  request.on('end', () => {
    const body = Buffer.concat(chunks)
    const text = body.toString('utf8')
    received.push({
      url: request.url,
      type: request.headers['content-type'] ?? '',
      bytes: body.length,
      subject: /_subject[\s\S]{0,200}?SymCad problem report/.test(text),
      message: /Apply on Fillet/.test(text),
      attachment: /filename="[^"]+\.(png|symcad)"/.test(text),
    })
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ success: 'true', message: 'ok' }))
  })
})
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))
log('relay', `listening on ${PORT}`)

const setValue = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return null
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return el.value
})()`)
const click = (client, selector) => client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const attr = (client, selector, name) => client.evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute(${JSON.stringify(name)})`)

let child
let client
try {
  process.env.SYMCAD_REPORT_ENDPOINT = `http://127.0.0.1:${PORT}/report`
  process.env.SYMCAD_NO_BROWSER = '1'
  const started = await launch(PORT + 100, 'email-delivery')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(1200)

  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))"), 'report dialog')
  await sleep(400)

  const fill = async () => {
    await setValue(client, '[data-field=happened]', 'Apply on Fillet left the part unchanged and the panel stayed open.')
    await setValue(client, '[data-field=expected]', 'Round the four vertical edges by 4 mm.')
    await setValue(client, '[data-field=steps]', '1. Open a box 2. Solid → Fillet 3. Apply')
    await setValue(client, '[data-field=contact]', 'tester@example.com')
  }
  await fill()

  // Part 1: local relay accepts the message.
  await click(client, '[data-report-send]')
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-result=\"sent\"], [data-report-result=\"unsent\"]'))"), 'first result', 60000)
  await sleep(500)
  const first = await attr(client, '[data-report-result]', 'data-report-result')
  log('local relay result', first)
  check('relay accepts the report (dialog says sent)', first === 'sent', String(first))
  const posted = received.at(-1)
  log('relay received', JSON.stringify(posted))
  check('relay received a multipart post', Boolean(posted) && posted.type.startsWith('multipart/form-data'), posted?.type)
  check('relay received the subject', Boolean(posted?.subject))
  check('relay received the report text', Boolean(posted?.message))
  check('relay received an attachment', Boolean(posted?.attachment))

  // Part 2: the built-in route for support@symcad.id.lv, as shipped. The env
  // override is read when the app starts, so a fresh launch is required.
  killApp(PORT + 100)
  await exitChild(child)
  child = null
  delete process.env.SYMCAD_REPORT_ENDPOINT
  const second = await launch(PORT + 200, 'email-site')
  child = second.child
  client = second.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  const outcome = await client.evaluate(`(async () => window.symcad.testProblemReport(''))()`)
  log('built-in relay outcome', JSON.stringify(outcome))
  check('built-in relay answers without throwing', Boolean(outcome) && typeof outcome.delivery === 'string')
  // The SymCad website answers with a ticket reference; only that proves the
  // message was accepted for support@symcad.id.lv.
  check('built-in site mailbox accepts the message', outcome?.delivery === 'sent' && /^SC-/.test(outcome?.detail ?? ''), JSON.stringify(outcome))
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  server.close()
  if (child) { killApp(PORT + 100); await exitChild(child) }
}

if (failures.length) {
  log(`RESULT FAIL ${failures.length}: ${failures.join(' | ')}`)
  process.exitCode = 1
} else {
  log('RESULT PASS email delivery')
}
