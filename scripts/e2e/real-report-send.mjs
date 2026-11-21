import { log, launch, waitFor, exitChild, killApp } from './lib.mjs'

/**
 * Real "Report a problem" send through the built-in SymCad website endpoint.
 *
 * Runs the actual dialog with a project and the default attachment ticks, then
 * prints the reference the site assigned. The companion check reads the
 * support@symcad.id.lv mailbox over IMAP and confirms the attachments arrived.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const DEBUG_PORT = 9995
const marker = `Real send verification ${new Date().toISOString()}`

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
let reference = ''
let outcome = ''
try {
  delete process.env.SYMCAD_REPORT_ENDPOINT
  process.env.SYMCAD_NO_BROWSER = '1'
  const started = await launch(DEBUG_PORT, 'real-report')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(1500)
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-dialog]'))"), 'report dialog')
  await sleep(500)

  await setValue(client, '[data-field=happened]', `${marker}. The report form must reach support@symcad.id.lv with the project, log and screenshot.`)
  await setValue(client, '[data-field=expected]', 'The support mailbox receives the report with attachments.')
  await setValue(client, '[data-field=steps]', '1. Open SymCad 2. Report a problem 3. Send by e-mail')
  await setValue(client, '[data-field=contact]', 'support@symcad.id.lv')

  const checked = await client.evaluate("JSON.stringify(Object.fromEntries([...document.querySelectorAll('[data-att]')].map((el) => [el.getAttribute('data-att'), el.checked])))")
  log('attachments', checked)

  await click(client, '[data-report-send]')
  await waitFor(async () => client.evaluate("Boolean(document.querySelector('[data-report-result=\"sent\"], [data-report-result=\"unsent\"]'))"), 'result', 150000)
  await sleep(500)
  outcome = await attr(client, '[data-report-result]', 'data-report-result')
  const delivery = await attr(client, '[data-report-result]', 'data-delivery')
  reference = (await client.evaluate("document.querySelector('[data-report-reference]')?.innerText ?? ''")).trim()
  const folder = (await client.evaluate("document.querySelector('.report-result-actions code')?.innerText ?? ''")).trim()
  log('outcome', outcome, delivery, JSON.stringify(reference))
  log('folder', folder)
  if (outcome !== 'sent' || !/^SC-/.test(reference)) throw new Error(`send failed: ${outcome} ${delivery} ${reference}`)
  console.log('REFERENCE=' + reference)
  console.log('MARKER=' + marker)
} catch (error) {
  log('ERROR', error?.stack ?? String(error))
  process.exitCode = 1
} finally {
  if (child) { killApp(DEBUG_PORT); await exitChild(child) }
}
