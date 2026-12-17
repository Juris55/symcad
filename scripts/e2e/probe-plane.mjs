import { launch, waitFor, exitChild, log } from './lib.mjs'

const port = Number(process.argv[2] ?? 9420)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
try {
  const one = await launch(port, 'probe-plane')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  const clickText = (sel, text) => client.evaluate(`(() => { const hit=[...document.querySelectorAll(${JSON.stringify(sel)})].find((b)=>(b.innerText||'').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase())); hit?.click(); return Boolean(hit) })()`)
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(300)
  await clickText('button', 'Kaste')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'dialog')
  await sleep(200)
  await clickText('.part-builder-modal button', 'Izveidot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'created')
  await sleep(800)
  log('title before', await client.evaluate('document.title'))
  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  const clicked = await client.evaluate("(() => { const b=[...document.querySelectorAll('button')].find((x)=>((x.getAttribute('aria-label')||x.getAttribute('title')||'').trim()==='Skices plakne')); if(!b) return 'missing'; b.click(); return 'clicked' })()")
  await sleep(900)
  log('clicked', clicked)
  log('title after', await client.evaluate('document.title'))
  log('offset', await client.evaluate("(() => { const l=[...document.querySelectorAll('.sketch-pad label')].find((e)=>/Nobīde/i.test(e.innerText||'')); return l?.querySelector('input')?.value ?? null })()"))
  log('toasts', await client.evaluate("(() => [...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText.trim()).slice(-4))()"))
} catch (error) {
  log('ERROR', String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
}
