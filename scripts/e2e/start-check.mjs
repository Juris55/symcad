import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { connect } from './cdp.mjs'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9377)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function shot(client, name) {
  await sleep(400)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}

const clickText = (client, selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true }
})()`)

const setLanguage = async (client, code) => {
  await client.evaluate(`(() => {
    const sel = document.querySelector('.start-nav-language select')
    if (!sel) return { ok: false }
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(sel, ${JSON.stringify(code)})
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    return { ok: true }
  })()`)
  return client.evaluate(`(() => ({
    title: document.querySelector('.start-body h1')?.innerText ?? null,
    subtitle: document.querySelector('.start-subtitle')?.innerText?.slice(0, 50) ?? null,
    recent: document.querySelector('.start-recent-empty')?.innerText?.slice(0, 45) ?? null,
    lang: localStorage.getItem('symcad-language'),
  }))()`)
}

const checks = []
const check = (name, ok, note) => {
  checks.push({ ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note)}`)
}

let client
let child
try {
  const one = await launch(port, 'start-check')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)

  // Latvian (first default) start screen text.
  const lvState = await setLanguage(client, 'lv')
  check('Latviešu sākuma ekrāns', lvState.title === 'Sākums' && String(lvState.subtitle).startsWith('Izveidojiet jaunu'), lvState)
  await shot(client, '01-sakums.png')

  // Russian translation of the start.* namespace comes from i18n/start.ts now.
  const ruState = await setLanguage(client, 'ru')
  check('Krievu tulkojums ruStarts', ruState.title === 'Главная' && String(ruState.subtitle).startsWith('Создайте'), ruState)
  await shot(client, '08-sakums-krievalodas.png')

  // English for good measure.
  const enState = await setLanguage(client, 'en')
  check('Angļu tulkojums', enState.title === 'Home', enState)

  // Library dialog from the start screen (stays above the start page now).
  await setLanguage(client, 'lv')
  const libraryCard = await clickText(client, '.start-card', 'bibliotēka')
  log('library click', JSON.stringify(libraryCard))
  await waitFor(async () => {
    try { return await client.evaluate("!!document.querySelector('.library-modal')") } catch { return false }
  }, 'library open')
  await sleep(400)
  const libraryState = await client.evaluate(`(() => {
    const modal = document.querySelector('.library-modal')
    if (!modal) return null
    const text = (modal.innerText || '').replace(/\\s+/g, ' ').slice(0, 240)
    return {
      title: /da\\u013cu bibliot\\u0113ka|part library/i.test(text),
      buttons: [...modal.querySelectorAll('button')].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 8),
    }
  })()`)
  check('Bibliotēkas logs ar pogām', !!(libraryState?.title && libraryState.buttons.length >= 2), libraryState)
  await shot(client, '09-biblioteka.png')
  await client.evaluate("(() => { document.querySelector('.modal-backdrop')?.click(); return true })()")
  await sleep(300)
  const libGone = await client.evaluate("(() => !document.querySelector('.library-modal'))()")
  check('Bibliotēkas aizvēršana', libGone, { libGone })

  // Shortcut dialog from the start screen tools row.
  const shortcuts = await clickText(client, '.start-card', 'īsinājumtaustiņi')
  log('shortcuts click', JSON.stringify(shortcuts))
  await waitFor(async () => {
    try { return await client.evaluate("!!document.querySelector('.shortcuts-modal')") } catch { return false }
  }, 'shortcuts open')
  await sleep(400)
  const shortcutState = await client.evaluate("(() => ({ shortcutsOpen: !!document.querySelector('.shortcuts-modal'), rows: document.querySelectorAll('.shortcut-row').length }))()")
  check('Īsinājumu logs', shortcutState.shortcutsOpen && shortcutState.rows > 3, shortcutState)
  await shot(client, '10-isinajumi.png')

  // Close the modal and return to the start page.
  await client.evaluate("(() => { document.querySelector('.modal-backdrop')?.click(); return true })()")
  await waitFor(async () => {
    try { return !(await client.evaluate("!!document.querySelector('.shortcuts-modal')")) } catch { return false }
  }, 'shortcuts closed')
  const startStill = await client.evaluate("!!document.querySelector('.start-screen')")
  check('Sākuma ekrāns paliek pēc loga aizvēršanas', startStill, { startStill })

  // Example card from the start screen opens the part builder with the family.
  const startVisible = await client.evaluate("!!document.querySelector('.start-screen')")
  const example = await clickText(client, '.start-example', 'skrūve')
  log('example click', JSON.stringify(example))
  await waitFor(async () => {
    try { return await client.evaluate("!!document.querySelector('.part-builder-modal')") } catch { return false }
  }, 'example builder open')
  await sleep(500)
  const exampleState = await client.evaluate("(() => ({ modal: !!document.querySelector('.part-builder-modal'), title: document.querySelector('.part-builder-modal header strong')?.innerText ?? null }))()")
  check('Piemērs atver detaļu veidotāju', startVisible && example.ok && exampleState.modal, exampleState)
  await shot(client, '12-piemeri.png')
  await client.evaluate("(() => { document.querySelector('.part-builder-modal header button')?.click(); return true })()")
  await sleep(500)
  const workspaceShown = await client.evaluate("(() => !document.querySelector('.start-screen'))()")
  check('Piemērs aizver sākuma ekrānu un rāda darbvietu', workspaceShown, { workspaceShown })

  await shot(client, '11-mais-jauna-detalas.png')

  await exitChild(child, 0)
} catch (error) {
  checks.push({ ok: false, note: String(error) })
  log(`FAIL pārtraukts ${error}`)
  if (child?.pid) { try { child.kill() } catch { /* ignore */ } }
  process.exit(1)
}
log(`${checks.filter((c) => c.ok).length}/${checks.length} pārbaudes izturētas`)
process.exit(checks.every((c) => c.ok) ? 0 : 1)
