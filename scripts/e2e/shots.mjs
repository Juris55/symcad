import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { connect } from './cdp.mjs'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9371)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Full-window PNG through CDP (works in Electron where canvas.toDataURL can too). */
async function shot(client, name) {
  await sleep(400)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const file = join(shotsDir, name)
  writeFileSync(file, Buffer.from(result.data, 'base64'))
  log(`shot ${name} -> ${file}`)
}

const clickLabel = (client, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const buttons = [...document.querySelectorAll('button')]
  const hit = buttons.find((b) => re.test(b.getAttribute('aria-label') || '') || re.test(b.getAttribute('title') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)

const clickText = (client, selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true }
})()`)

const errors = () => client.evaluate(`(() => ({
  logs: (window.__symcadErrors ?? []).slice(-5),
  toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2),
}))()`)

let client
let child
try {
  const launch1 = await launch(port, 'shots')
  client = launch1.client
  child = launch1.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await client.send('Page.enable').catch(() => undefined)
  await sleep(700)

  await shot(client, '01-sakums.png')

  // Language switch check on the start screen.
  await client.evaluate(`(() => {
    const sel = document.querySelector('.start-nav-language select')
    if (!sel) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(sel, 'lv')
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)

  // First tutorial dialog.
  const opened = await clickText(client, '.start-card', 'pirmā pamācība')
  log('tutorial card', JSON.stringify(opened))
  await sleep(450)
  await shot(client, '02-pirma-pamaciba.png')
  await client.evaluate("(() => { document.querySelector('.start-tutorial-head button')?.click(); return true })()")
  await sleep(250)

  // New part from the start screen.
  const part = await clickText(client, '.start-card', 'jauna detaļa')
  log('new part card', JSON.stringify(part))
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace shown')
  await sleep(600)

  await shot(client, '03-darbnica.png')

  // Build a bolt with a real thread: the ribbon "Vītne" opens the part
  // builder, where the thread family offers "Skrūve (ārējā)".
  await clickText(client, '.workspace-tab', 'cietvielas')
  await sleep(400)
  const bolt = await clickLabel(client, '^(vītne|thread)$')
  log('bolt command', JSON.stringify(bolt))
  if (bolt.ok) {
    await waitFor(() => client.evaluate("!!document.querySelector('.part-builder-modal')"), 'part builder open')
    await sleep(300)
    await clickText(client, '.part-builder-modal button', 'skrūve')
    await sleep(300)
    await shot(client, '04-skruve-izvele.png')
    await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
    await waitFor(async () => ((await client.evaluate("document.querySelector('.object-card')?.innerText || ''")) || '').toLowerCase().includes('vītne'), 'bolt created')
    await sleep(1200)
    await clickLabel(client, 'fit|izmēr.*visu|maximize|aizpild')
    await sleep(700)
    await shot(client, '05-vitne-skruve.png')
  } else {
    log('BOLT NOT FOUND: artefakts nav izveidots')
  }

  // Build a nut with the internal thread and countersunk mouths.
  const nut = await clickLabel(client, '^(vītne|thread)$')
  if (nut.ok) {
    await waitFor(() => client.evaluate("!!document.querySelector('.part-builder-modal')"), 'nut builder open')
    await sleep(300)
    const chip = await clickText(client, '.part-builder-modal button', 'uzgrieznis')
    log('nut chip', JSON.stringify(chip))
    await sleep(300)
    const create = await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
    log('nut create click', JSON.stringify(create))
    await sleep(2500)
    const state = await errors()
    log('nut state', JSON.stringify(state))
    const probe2 = await client.evaluate(`(() => ({
      cards: document.querySelectorAll('.object-card').length,
      modal: !!document.querySelector('.part-builder-modal'),
      modalError: document.querySelector('.part-builder .pb-error, .part-builder-modal [class*=error]')?.innerText ?? null,
      body: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 160),
    }))()`)
    log('nut probe', JSON.stringify(probe2))
    if (probe2.cards >= 1) {
      await sleep(1400)
      await shot(client, '06-vitne-uzgrieznis.png')
    }
  } else {
    log('NUT NOT FOUND: artefakts nav izveidots')
  }

  // "Stienis ar caurumu (abas)": the rod that carries both thread directions
  // through the bore, one more look at the helical ridge up close.
  const rod = await clickLabel(client, '^(vītne|thread)$')
  if (rod.ok) {
    await waitFor(() => client.evaluate("!!document.querySelector('.part-builder-modal')"), 'rod builder open')
    await sleep(300)
    await clickText(client, '.part-builder-modal button', 'stienis')
    await sleep(400)
    await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
    await sleep(2500)
    await shot(client, '07-stienis-ar-caurumu.png')
  }

  const state = await errors()
  log('error tail', JSON.stringify(state))
  await client.evaluate('(() => { window.close(); return true })()').catch(() => undefined)
  const code = await exitChild(child)
  log('close', code)
} catch (error) {
  log('ERROR', error?.stack ?? String(error))
  try {
    if (client) await shot(client, '99-kluda.png')
  } catch { /* best effort */ }
  killApp(port)
} finally {
  if (child && child.exitCode === null) await exitChild(child, 6000)
}

const files = existsSync(shotsDir) ? readdirSync(shotsDir) : []
console.log(`\nEkrānuzņēmumi (${files.length})`)
if (existsSync(join(shotsDir, '01-sakums.png'))) rmSync(join(shotsDir, '.keep'), { force: true })
files.sort().forEach((file) => console.log(` - ${file}`))
