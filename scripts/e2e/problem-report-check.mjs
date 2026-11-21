import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

/**
 * "Report a problem": opens the real form, fills every field, collects the
 * bundle and checks the files on disk. The mailbox must never appear in the
 * interface, and the dialog must not send anything unless Send is pressed.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let client
let child
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const text = (s) => client.evaluate(`(() => document.querySelector(${JSON.stringify(s)})?.innerText?.trim() ?? '')()`)
const setValue = (s, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(s)})
  if (!el) return null
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return el.value
})()`)
const shot = async (name) => {
  await sleep(500)
  const r = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}`, Buffer.from(r.data, 'base64'))
  log('shot', name)
}

// A closed local port guarantees the send path fails fast and never mails the
// real mailbox during automation; the form must then say "not sent".
process.env.SYMCAD_REPORT_ENDPOINT = 'http://127.0.0.1:9/report'
// The WhatsApp channel must copy the text and save the bundle without opening
// a real browser window during the test.
process.env.SYMCAD_NO_BROWSER = '1'

const failures = []
const check = (label, condition, detail = '') => {
  if (condition) log('PASS', label)
  else { failures.push(label); log('FAIL', label, detail) }
}

try {
  const started = await launch(9879, 'problem-report')
  child = started.child
  client = started.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(1200)

  // Ctrl+Shift+B opens the form.
  await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', ctrlKey: true, shiftKey: true, bubbles: true }))")
  await waitFor(async () => await exists('[data-report-dialog]'), 'report dialog')
  await sleep(400)
  check('form opens with Ctrl+Shift+B', await exists('[data-report-dialog]'))
  const overflow = await client.evaluate("(() => { const b = document.querySelector('.report-body'); return b ? b.scrollWidth - b.clientWidth : -1 })()")
  check('form fits without horizontal scrolling', overflow <= 1, String(overflow))
  check('all four fields are present', await client.evaluate("['happened','expected','steps','contact'].every((k) => Boolean(document.querySelector(`[data-field=${k}]`)))"))
  check('all four attachments are listed', await client.evaluate("['screenshots','lastFailure','project','machine'].every((k) => Boolean(document.querySelector(`[data-att=${k}]`)))"))

  const body = await client.evaluate('document.body.innerText')
  check('mailbox is hidden from the interface', !body.includes('support@symcad.id.lv') && !body.includes('@gmail.com'), 'mailbox leaked into the DOM')

  await setValue('[data-field=happened]', 'Apply on Fillet left the part unchanged and the panel stayed open.')
  await setValue('[data-field=expected]', 'Round the four vertical edges by 4 mm.')
  await setValue('[data-field=steps]', '1. Open a box\n2. Solid → Fillet\n3. Pick four edges, type 4 mm, Apply')
  await setValue('[data-field=contact]', 'tester@example.com')
  await shot('0187-report-problem-form.png')

  // Collect only: the bundle must land on disk with every ticked file.
  await click('[data-report-collect]')
  await waitFor(async () => await exists('[data-report-result]'), 'collected result', 30000)
  await sleep(400)
  const folder = await text('.report-result-actions code')
  log('folder', folder)
  check('result panel reports the saved bundle', (await client.evaluate("document.querySelector('[data-report-result]')?.getAttribute('data-report-result')")) === 'saved')
  check('bundle folder exists', Boolean(folder) && existsSync(folder), folder)
  const files = folder && existsSync(folder) ? readdirSync(folder) : []
  log('files', JSON.stringify(files))
  check('report.txt written', files.includes('report.txt'))
  check('report.json written', files.includes('report.json'))
  check('window screenshot written', files.includes('window.png'))
  check('machine info written', files.includes('machine-info.txt'))
  check('project document written', files.some((name) => name.toLowerCase().endsWith('.symcad')))
  const reportText = folder && files.includes('report.txt') ? readFileSync(join(folder, 'report.txt'), 'utf8') : ''
  check('answers are in the report', reportText.includes('Round the four vertical edges by 4 mm.') && reportText.includes('tester@example.com'))
  check('machine details are in the report', reportText.includes('Operating system:') && reportText.includes('SymCad version:'))
  const reportJson = folder && files.includes('report.json') ? JSON.parse(readFileSync(join(folder, 'report.json'), 'utf8')) : {}
  check('report.json names the project instead of embedding it', typeof reportJson.project === 'string' && reportJson.project.toLowerCase().endsWith('.symcad'), JSON.stringify(reportJson.project))
  check('report.json stays small', JSON.stringify(reportJson).length < 200000, String(JSON.stringify(reportJson).length))
  check('screen is in the report', reportText.includes('Screen:'))
  check('report never repeats the mailbox', !reportText.includes('symcad24@gmail.com'))

  const toast = await text('.toast-message')
  log('toast', toast)
  check('toast confirms the saved report', /saglabāt|saved/i.test(toast))

  // WhatsApp channel: the group is the route that needs no mailbox activation.
  check('WhatsApp send button is offered', await exists('[data-report-whatsapp]'))
  check('e-mail send button is still offered', await exists('[data-report-send]'))
  await click('[data-report-whatsapp]')
  await waitFor(async () => await exists('[data-report-result="whatsapp"]'), 'whatsapp result', 40000)
  await sleep(400)
  const whatsappText = await text('[data-report-result="whatsapp"]')
  log('whatsapp panel', whatsappText.replace(/\s+/g, ' ').slice(0, 240))
  check('WhatsApp result names its channel', (await client.evaluate("document.querySelector('[data-report-result]')?.getAttribute('data-channel')")) === 'whatsapp')
  check('WhatsApp result copies the report text', (await client.evaluate("document.querySelector('[data-report-copied]')?.getAttribute('data-report-copied')")) === 'yes')
  check('WhatsApp result keeps the bundle folder', Boolean(await text('.report-result-actions code')))
  check('WhatsApp result offers the group again', await exists('[data-report-open-group]'))
  const overflowResult = await client.evaluate("(() => { const b = document.querySelector('.report-body'); return b ? b.scrollWidth - b.clientWidth : -1 })()")
  check('WhatsApp result fits the dialog width', overflowResult <= 1, String(overflowResult))
  const waToast = await text('.toast-message')
  check('toast explains the copied text', /nokopēt|copied/i.test(waToast), waToast)
  const waFolder = await text('.report-result-actions code')
  const waFiles = waFolder && existsSync(waFolder) ? readdirSync(waFolder) : []
  check('WhatsApp bundle written', waFiles.includes('report.txt') && waFiles.includes('report.json'), JSON.stringify(waFiles))
  const clipboard = await client.evaluate("window.symcad.submitProblemReportToWhatsApp ? 'bridge' : 'missing'")
  check('WhatsApp bridge is exposed', clipboard === 'bridge')
  await client.evaluate("document.querySelector('[data-report-result]')?.scrollIntoView({ block: 'center' })")
  await sleep(300)
  await shot('0189-report-problem-whatsapp.png')

  // Send against the unreachable test relay: the dialog must say "not sent" and
  // must never claim delivery.
  await click('[data-report-send]')
  await waitFor(async () => await exists('[data-report-result="unsent"]'), 'unsent result', 40000)
  await sleep(400)
  const unsentText = await text('[data-report-result="unsent"]')
  log('unsent panel', unsentText.replace(/\s+/g, ' ').slice(0, 240))
  check('failed send shows the unsent state', await exists('[data-report-result="unsent"]'))
  check('unsent state never claims delivery', !(await exists('[data-report-result="sent"]')))
  check('unsent panel says the report is only saved', /Nav nosūtīts|not sent|saglabāta/i.test(unsentText))
  check('unsent panel explains the reason', /savienojum|connection|offline|sertifik/i.test(unsentText))
  check('unsent panel keeps the folder and retry', Boolean(await text('.report-result-actions code')) && Boolean(await exists('[data-report-retry]')))
  const unsentToast = await text('.toast-message')
  check('toast says not sent', /Nav nosūtīts|not sent/i.test(unsentToast), unsentToast)
  await shot('0188-report-problem-unsent.png')

  const foreignFolder = await client.evaluate("window.symcad.openProblemReportFolder('C:/Windows')")
  check('opening a folder outside the report root is refused', foreignFolder === false, String(foreignFolder))

  await client.evaluate("document.querySelector('[data-report-dialog] .settings-close')?.click()")
  await waitFor(async () => !(await exists('[data-report-dialog]')), 'dialog closed')
  check('form closes', !(await exists('[data-report-dialog]')))

  // Settings → Reports: the support group is editable and the link is public.
  await click('.avatar-button')
  await waitFor(async () => await exists('.settings-modal'), 'settings')
  await sleep(400)
  await client.evaluate("document.querySelector('.settings-nav button[data-section=\"reports\"]')?.click()")
  await waitFor(async () => await exists('[data-support-group-open]'), 'reports section', 20000)
  await sleep(300)
  const settingsInfo = await client.evaluate(`(() => {
    const modal = document.querySelector('.settings-modal')
    const input = modal?.querySelector('.su-row input')
    return {
      groupButton: Boolean(modal?.querySelector('[data-support-group-open]')),
      copyButton: Boolean(modal?.querySelector('[data-support-group-copy]')),
      placeholder: input?.getAttribute('placeholder') ?? '',
      mailbox: (modal?.innerText ?? '').includes('symcad24@gmail.com'),
      rawKeys: /\\bui\\.report_|\\bui\\.report_settings_/.test(modal?.innerText ?? ''),
    }
  })()`)
  log('settings reports', JSON.stringify(settingsInfo))
  check('support group can be opened from Settings', settingsInfo.groupButton)
  check('support group link can be copied', settingsInfo.copyButton)
  check('built-in group link is prefilled as the placeholder', settingsInfo.placeholder.includes('chat.whatsapp.com'))
  check('mailbox stays hidden in Settings', !settingsInfo.mailbox)
  check('report settings render translated text', !settingsInfo.rawKeys)
  await client.evaluate("document.querySelector('.settings-modal header button')?.click()")
  await waitFor(async () => !(await exists('.settings-modal')), 'settings closed')
} catch (error) {
  failures.push(`exception: ${error?.message ?? error}`)
  log('ERROR', error?.stack ?? String(error))
} finally {
  try { if (client) await client.send('Page.captureScreenshot', { format: 'png' }) } catch { /* ignore */ }
  if (child) { killApp(9879); await exitChild(child) }
}

if (failures.length) {
  log(`RESULT FAIL ${failures.length}: ${failures.join(' | ')}`)
  process.exitCode = 1
} else {
  log('RESULT PASS problem report')
}
