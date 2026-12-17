import { launch, waitFor, exitChild, log } from './lib.mjs'
import { writeFileSync } from 'node:fs'

/**
 * Dump every Run-Tests row (group, name, raw detail) so the detail texts can
 * be translated from a real inventory.
 */
const port = Number(process.argv[2] ?? 9461)
const lang = process.argv[3] ?? 'en'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const workspaceReady = async () => {
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
}

try {
  const app = await launch(port, `dump-selftest-${Date.now()}`)
  client = app.client
  await workspaceReady()
  await client.evaluate("(() => { const b=[...document.querySelectorAll('button')].find((x)=>/(Iestatījumi|Settings)$/i.test((x.getAttribute('title')||'').trim())); b?.click(); return Boolean(b) })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.settings-modal')"), 'settings dialog')
  await client.evaluate(`(() => {
    const select = [...document.querySelectorAll('.settings-modal select')].find((s) => [...s.options].some((o) => o.value === '${lang}'))
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, '${lang}')
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(800)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.settings-nav button, .settings-modal nav button')].find((b) => /test/i.test(b.innerText || ''))
    hit?.click()
    return Boolean(hit)
  })()`)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.selftest-panel')"), 'selftest panel')
  await client.evaluate("(() => { document.querySelector('.selftest-run')?.click(); return true })()")
  // Read the row count until it stops growing for five seconds.
  let last = -1
  let stable = 0
  for (let step = 0; step < 300; step += 1) {
    await sleep(1000)
    const count = Number(await client.evaluate("document.querySelectorAll('.selftest-row').length"))
    if (count === last) stable += 1
    else { stable = 0; last = count }
    if (stable >= 5 && count > 0) break
  }
  log('rows stable at', last)
  const rows = await client.evaluate("(() => [...document.querySelectorAll('.selftest-group')].flatMap((section) => { const group = section.querySelector('h4')?.innerText?.replace(/\\s*\\d+$/, '') ?? ''; return [...section.querySelectorAll('.selftest-row')].map((row) => ({ group, name: row.querySelector('.selftest-name')?.innerText ?? '', detail: row.querySelector('.selftest-detail')?.innerText ?? '' })) }))()")
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/selftest-rows.json', JSON.stringify(rows, null, 1))
  log('rows', rows.length)
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
}
