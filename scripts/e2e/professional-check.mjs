import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, ps, root } from './lib.mjs'

const port = 9520
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 320))
}
const shot = async (name) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}

const click = (selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const clickAction = (action) => click(`[data-action="${action}"]`)
const text = (selector) => client.evaluate(`(() => document.querySelector(${JSON.stringify(selector)})?.innerText ?? '')()`)
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)

const resetStart = async () => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists('.start-screen'), 'start screen after reload', 15000)
  await sleep(550)
}

const closeModal = async (selector) => {
  await client.evaluate(`(() => { const modal=document.querySelector(${JSON.stringify(selector)}); const button=modal?.querySelector('header button'); button?.click(); return Boolean(button) })()`)
  await sleep(350)
}

const cancelNative = async (title) => {
  try {
    const out = ps(['-Title', title, '-Cancel'])
    log('cancel dialog', title, out.trim().replace(/\s+/g, ' ').slice(0, 120))
  } catch (error) {
    log('cancel dialog failed', title, String(error).slice(0, 120))
  }
  await sleep(650)
}

const testStartAction = async (action, expectation) => {
  await resetStart()
  const clicked = await clickAction(action)
  await sleep(650)
  if (!clicked) { record(`Sākums: ${action}`, false, 'button not found'); return }
  if (expectation === 'workspace') {
    record(`Sākums: ${action} → darbvieta`, !(await exists('.start-screen')) && (await exists('.workspace-tab')), null)
    return
  }
  if (expectation === 'library' || expectation === 'tutorial' || expectation === 'shortcuts' || expectation === 'settings') {
    const modal = expectation === 'library' ? '.library-modal' : expectation === 'tutorial' ? '.tutorial-center' : expectation === 'shortcuts' ? '.shortcuts-modal' : '.settings-modal'
    const opened = await exists(modal)
    record(`Sākums: ${action} → ${expectation}`, opened && !(await exists('.start-screen')), { modal })
    if (opened) await closeModal(modal)
    return
  }
  if (expectation === 'builder') {
    const opened = await exists('.part-builder-modal')
    record(`Sākums: ${action} → detaļas veidotājs`, opened && !(await exists('.start-screen')), null)
    if (opened) await closeModal('.part-builder-modal')
    return
  }
  if (expectation === 'start') {
    record('Sākums: Sākums paliek sākuma lapā', await exists('.start-screen'), null)
    return
  }
  if (expectation === 'restore') {
    const toast = await exists('.toast-message')
    record('Sākums: nav autosave → redzams paziņojums', toast && (await exists('.start-screen')), await text('.toast-message'))
    return
  }
  if (expectation === 'recent') {
    record('Sākums: Nesenie ritina uz neseno sadaļu', await exists('#start-recent'), null)
    return
  }
  if (expectation.startsWith('dialog:')) {
    const title = expectation.slice(7)
    await waitFor(() => Promise.resolve(ps(['-List']).includes(title)), `dialog ${title}`, 10000)
    await cancelNative(title)
    // A cancelled native dialog may legitimately return to the launcher, so the
    // important result is that the button opened the right dialog at all.
    record(`Sākums: ${action} → ${title}`, true, { dialog: title })
  }
}

try {
  const one = await launch(port, 'professional')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)

  const actions = [
    ['back', 'workspace'], ['nav-home', 'start'],
    ['nav-new-part', 'workspace'], ['card-new-part', 'workspace'], ['card-new-assembly', 'workspace'],
    ['nav-library', 'library'], ['card-library', 'library'],
    ['nav-tutorial', 'tutorial'], ['card-tutorial', 'tutorial'],
    ['nav-shortcuts', 'shortcuts'], ['card-shortcuts', 'shortcuts'],
    ['nav-settings', 'settings'], ['card-settings', 'settings'],
    ['nav-open', 'dialog:Open SymCad document'], ['card-open', 'dialog:Open SymCad document'],
    ['card-import', 'dialog:Import mesh'],
    ['nav-reference', 'dialog:Reference drawing'], ['card-reference', 'dialog:Reference drawing'],
    ['nav-save', 'dialog:Save SymCad document'],
    ['nav-restore', 'restore'], ['nav-recent', 'recent'],
    ['example-bolt', 'builder'], ['example-nut', 'builder'], ['example-gear', 'builder'],
  ]
  for (const [action, expectation] of actions) await testStartAction(action, expectation)

  // Settings: light theme survives every self-test, including restore-defaults.
  await resetStart()
  await clickAction('card-new-part')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace after new part')
  await sleep(500)
  await click('.avatar-button')
  await waitFor(async () => await exists('.settings-modal'), 'settings')
  await click('[data-section="appearance"]')
  await sleep(300)
  const sections = ['general', 'appearance', 'layout', 'icons', 'view', 'geometry', 'ai', 'files', 'integration', 'advanced', 'tests']
  let sectionsOk = true
  for (const section of sections) {
    await click(`[data-section="${section}"]`)
    await sleep(180)
    const body = await text('.settings-content')
    if (!body.trim()) { sectionsOk = false; record(`Iestatījumi: sadaļa ${section}`, false, 'empty') }
  }
  record('Iestatījumi: visas 11 sadaļas atveras', sectionsOk)
  await click('[data-section="appearance"]')
  await sleep(250)
  await click('[data-value="light"]')
  await sleep(500)
  const light = await client.evaluate("document.documentElement.dataset.theme === 'light' && JSON.parse(localStorage.getItem('symcad-settings') || '{}').state?.theme === 'light'")
  record('Gaišā tēma ieslēdzas', light)
  await click('[data-section="tests"]')
  await sleep(250)
  await click('.selftest-run')
  await waitFor(async () => await client.evaluate("(() => { const b=document.querySelector('.selftest-run'); return Boolean(b && !b.disabled && document.querySelectorAll('.selftest-row').length > 20) })()"), 'self-tests finished', 90000)
  const runState = await client.evaluate(`(() => ({
    theme: document.documentElement.dataset.theme,
    stored: JSON.parse(localStorage.getItem('symcad-settings') || '{}').state?.theme,
    total: document.querySelectorAll('.selftest-row').length,
    bad: document.querySelectorAll('.selftest-row.bad').length,
    summary: document.querySelector('.selftest-summary')?.innerText ?? '',
  }))()`)
  record('Run-Tests nepārslēdz gaišo tēmu uz tumšo', runState.theme === 'light' && runState.stored === 'light', runState)
  record('Run-Tests pabeidz visas pārbaudes', runState.total > 20, runState)
  record('Run-Tests bez kļūdām', runState.bad === 0, runState)
  await shot('70-run-tests-gaisa-tema.png')
  await closeModal('.settings-modal')
  await sleep(400)

  // Sheet metal end to end.
  await click('[data-tab="sheet"]')
  await sleep(300)
  await click('[data-command="templateLabel"]')
  await waitFor(async () => await exists('.part-builder-modal'), 'sheet builder')
  await sleep(400)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'sheet part created')
  await sleep(1600)
  const folded = await text('.object-card')
  await click('[data-tab="sheet"]')
  await sleep(250)
  await click('[data-command="sheetLabel"]')
  await sleep(1500)
  const flat = await text('.object-card')
  const name = await client.evaluate("(() => { const rows=[...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; return rows[rows.length-1]?.innerText ?? '' })()")
  record('Lokšņu metāls: salocīta detaļa izveidota', /Sheet|Blech|Lokš|Лис|Қаң|Plekk|Lakšt/i.test(name), name)
  record('Lokšņu metāls: Izklājums pārbūvē ģeometriju', folded !== flat, { folded: folded.slice(0, 80), flat: flat.slice(0, 80) })
  await shot('71-lokshnu-metals.png')

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 8000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · ${failed.map((entry) => entry.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  try { if (client) await shot('99-professional-error.png') } catch { /* ignore */ }
  if (child) await exitChild(child, 3000)
  killApp(port)
  process.exit(1)
}
