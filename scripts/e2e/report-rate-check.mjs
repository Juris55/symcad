import { createServer } from 'node:http'
import { log, launch, waitFor, exitChild, killApp } from './lib.mjs'

/** HTTP 429 must read as "too many reports", not a generic server error. */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PORT = 9894
const DEBUG_PORT = 9996
const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

const server = createServer((request, response) => {
  const chunks = []
  request.on('data', (chunk) => chunks.push(chunk))
  request.on('end', () => {
    response.writeHead(429, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ error: 'rate-limited', retryAfter: 120 }))
  })
})
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))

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
  process.env.SYMCAD_REPORT_ENDPOINT = `http://127.0.0.1:${PORT}/api/report`
  process.env.SYMCAD_NO_BROWSER = '1'
  const started = await launch(DEBUG_PORT, 'report-rate')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(900)
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))"), 'report dialog')
  await sleep(300)
  await setValue(client, '[data-field=happened]', 'Rate limit check')
  await click(client, '[data-report-send]')
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-result=\"unsent\"]'))"), 'unsent result', 90000)
  await sleep(300)
  const delivery = await attr(client, '[data-report-result]', 'data-delivery')
  const text = await client.evaluate("document.querySelector('[data-report-result]')?.innerText ?? ''")
  log('delivery', delivery)
  log('panel', JSON.stringify(text))
  check('429 is reported as rate-limited', delivery === 'rate', String(delivery))
  check('the panel explains the rate limit', /Pārāk daudz|too many/i.test(text), text)
  check('the report is still saved', /mapē|folder/i.test(text), text)
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  server.close()
  if (child) { killApp(DEBUG_PORT); await exitChild(child) }
}

if (failures.length) {
  log(`RESULT FAIL ${failures.length}: ${failures.join(' | ')}`)
  process.exitCode = 1
} else {
  log('RESULT PASS report rate limit message')
}
