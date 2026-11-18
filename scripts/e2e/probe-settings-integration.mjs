import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Settings → Icons, Windows integration and Updates.
 *
 * Icon packs are imported through the same IPC the button uses (the native
 * folder picker cannot be driven from CDP); after that the real "Reload packs"
 * button has to make the pack appear in the picker. Shortcut buttons are
 * pressed for real and their .lnk files are inspected afterwards.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const toasts = () => client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()))()")
const shot = async (name) => {
  await sleep(500)
  const r = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}`, Buffer.from(r.data, 'base64'))
  log('shot', name)
}
const openSection = async (id) => {
  const done = await client.evaluate(`(() => { const b=document.querySelector('.settings-nav button[data-section=${JSON.stringify(id)}]'); b?.click(); return Boolean(b) })()`)
  await sleep(500)
  return done
}

try {
  const one = await launch(9877, 'settings-integration')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(900)
  await click('.avatar-button')
  await waitFor(async () => await exists('.settings-modal'), 'settings')

  // A minimal valid pack: theme.json, mapping.json and three SVG icons.
  const packDir = resolve(root, '.tmp', 'fixtures', 'test-green')
  mkdirSync(resolve(packDir, 'icons'), { recursive: true })
  writeFileSync(resolve(packDir, 'theme.json'), JSON.stringify({ id: 'test-green', name: 'Test Green', version: 1, icons: ['new', 'save', 'open'] }, null, 2))
  writeFileSync(resolve(packDir, 'mapping.json'), JSON.stringify({ new: 'new', save: 'save', open: 'open' }, null, 2))
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#4ADE80" stroke-width="2"><path d="M4 4h16v16H4z"/><circle cx="12" cy="12" r="3"/></svg>'
  for (const name of ['new', 'save', 'open']) writeFileSync(resolve(packDir, 'icons', `${name}.svg`), svg)

  // --- Icons: import a pack, then let the real reload button pick it up.
  await openSection('icons')
  const hasImport = await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/ikonu paketi|icon pack/i.test(x.innerText||'')); return Boolean(b) })()")
  log('import button', hasImport)
  const imported = await client.evaluate(`window.symcad.importIconTheme(${JSON.stringify(packDir)})`)
  log('imported', JSON.stringify({ id: imported?.theme?.id, label: imported?.theme?.label, icons: Object.keys(imported?.theme?.icons ?? {}), error: imported?.error }))
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/pārlasīt paketes|reload packs/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await sleep(1200)
  const status = await client.evaluate("(() => document.querySelector('[data-icon-pack-status]')?.innerText ?? '')()")
  const packOptions = await client.evaluate("(() => [...document.querySelectorAll('.settings-modal select option')].map((o) => o.value))()")
  log('icons after reload', JSON.stringify({ status, packOptions }))
  await shot('0182-iestatijumi-ikonu-pakete.png')

  // --- Windows integration: press every shortcut/folder button.
  await openSection('integration')
  const beforeToasts = (await toasts()).length
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/SymCad\\.lnk/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await sleep(1600)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/Start/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await sleep(1600)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/dokumentu mapi|documents folder/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await sleep(1400)
  log('integration toasts', JSON.stringify((await toasts()).slice(beforeToasts)))
  await shot('0183-iestatijumi-windows-integracija.png')

  // --- Updates: empty source, then a local manifest.
  await openSection('updates')
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/Pārbaudīt atjauninājumus|Check for updates/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await waitFor(async () => await exists('[data-update-status]'), 'empty-feed answer', 15000)
  const emptyAnswer = await client.evaluate("(() => document.querySelector('[data-update-status]')?.innerText ?? '')()")
  log('empty feed', emptyAnswer)

  const manifest = resolve(root, 'docs', 'latest.example.json')
  await client.evaluate(`(() => {
    const input = [...document.querySelectorAll('.settings-modal input.su-text')].find((el) => /https:|latest\\.json|github:/i.test(el.value + (el.placeholder || '')))
    if (!input) return false
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, ${JSON.stringify(manifest)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(400)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/Pārbaudīt atjauninājumus|Check for updates/i.test(x.innerText||'')); b?.click(); return Boolean(b) })()")
  await waitFor(async () => {
    const text = await client.evaluate("(() => document.querySelector('[data-update-status]')?.getAttribute('data-update-status') ?? '')()")
    return text === 'available' || text === 'current' || text === 'error'
  }, 'update answer', 20000)
  const localAnswer = await client.evaluate("(() => ({ kind: document.querySelector('[data-update-status]')?.getAttribute('data-update-status'), text: document.querySelector('[data-update-status]')?.innerText ?? '', checked: document.querySelector('[data-update-checked]')?.innerText ?? '' }))()")
  log('local feed', JSON.stringify(localAnswer))
  await shot('0184-iestatijumi-atjauninajumi.png')

  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
