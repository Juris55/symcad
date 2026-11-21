import { createServer } from 'node:http'
import { log, launch, waitFor, exitChild, killApp } from './lib.mjs'

/**
 * "Report a problem" → SymCad website JSON API.
 *
 * The built-in endpoint (https://symcad.id.lv/api/report) takes the written
 * report plus one screenshot and, since 0.13.70, base64 attachments that the
 * site mailer puts into the support e-mail. This test drives the real dialog
 * against a local server that speaks exactly that schema and checks the payload
 * instead of only the success label.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PORT = 9892
const DEBUG_PORT = 9992
const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

const received = []
const server = createServer((request, response) => {
  const chunks = []
  request.on('data', (chunk) => chunks.push(chunk))
  request.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8')
    let body = null
    try { body = JSON.parse(text) } catch { /* recorded below */ }
    received.push({ url: request.url, bytes: Buffer.byteLength(text), body })
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ ok: true, reference: 'SC-TEST01', attachments: body?.attachments?.length ?? 0 }))
  })
})
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve))
log('site mock', `listening on ${PORT}`)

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
  const started = await launch(DEBUG_PORT, 'site-report')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(1500)
  // A real document, so the project attachment exists.
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))"), 'report dialog')
  await sleep(500)

  await setValue(client, '[data-field=happened]', 'Apply on Fillet left the part unchanged and the panel stayed open.')
  await setValue(client, '[data-field=expected]', 'Round the four vertical edges by 4 mm.')
  await setValue(client, '[data-field=steps]', '1. Open a box 2. Solid -> Fillet 3. Apply')
  await setValue(client, '[data-field=contact]', 'tester@example.com')

  await click(client, '[data-report-send]')
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-result=\"sent\"], [data-report-result=\"unsent\"]'))"), 'result', 90000)
  await sleep(500)
  const result = await attr(client, '[data-report-result]', 'data-report-result')
  const delivery = await attr(client, '[data-report-result]', 'data-delivery')
  log('dialog result', result, delivery)
  check('dialog reports the site API accepted the report', result === 'sent', String(result))

  const posted = received.at(-1)
  log('site mock received', JSON.stringify({ url: posted?.url, bytes: posted?.bytes, keys: posted?.body ? Object.keys(posted.body) : null, attachments: posted?.body?.attachments?.map((file) => `${file.name}:${file.type}:${file.data.length}`) }))
  const body = posted?.body ?? {}
  check('posted JSON to the site endpoint', posted?.url === '/api/report' && Boolean(body.description), posted?.url)
  check('description carries the user answer', /Apply on Fillet/.test(body.description ?? ''))
  check('description carries the machine details', /SymCad version/.test(body.description ?? ''))
  check('contact address travels as reply-to', body.email === 'tester@example.com', body.email)
  check('consent is set', body.consent === true)
  check('screenshot is an inline JPEG', /^data:image\/jpeg;base64,/.test(body.screenshotData ?? ''), String(body.screenshotData ?? '').slice(0, 30))
  check('screenshot is not sent twice as an attachment', !(body.attachments ?? []).some((file) => /window\.png$/.test(file.name)))
  const names = (body.attachments ?? []).map((file) => file.name)
  log('attachment names', JSON.stringify(names))
  check('project file is attached', names.some((name) => name.endsWith('.symcad')), JSON.stringify(names))
  check('log file is attached when present', names.includes('symcad-app.log'), JSON.stringify(names))
  const project = (body.attachments ?? []).find((file) => file.name.endsWith('.symcad'))
  check('project bytes decode to a document', Boolean(project) && Buffer.from(project.data, 'base64').toString('utf8').includes('"format":"symcad"'))
  check('attachment type is declared', Boolean(project) && project.type === 'application/json', project?.type)
  check('description stays below the site limit', (body.description ?? '').length <= 11500, String((body.description ?? '').length))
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
  log('RESULT PASS site report with attachments')
}
