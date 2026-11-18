import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Two safety checks on the user's save:
 *  1. The whole seat workflow (both faces, two holes switched off) applies once
 *     and leaves 35 796 vertices.
 *  2. Reopening the command and pressing Apply without changing anything must
 *     be a no-op — the part already shows this feature, so it may not be
 *     rebuilt into a torn boolean result.
 * `window.__applyLog` records every applySolidFeature call with its stack.
 */
const port = Number(process.argv[2] ?? 9433)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-phantom.symcad')
copyFileSync(source, local)
let client

const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'disc-phantom')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(3500)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)
  // Seat on, counterbore, both faces, two holes off — the same flow as the user.
  await client.evaluate(`(() => {
    const box = [...document.querySelectorAll('.solid-feature-check')].find((el) => /cauruma malu|hole rim/i.test(el.innerText || ''))
    box?.querySelector('input[type=checkbox]')?.click()
    return true
  })()`)
  await sleep(800)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('button')].find((b) => /Cilindrisks iegremdējums/i.test((b.innerText || '').trim()))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(500)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('button')].find((b) => /^Abas puses$/i.test((b.innerText || '').trim()))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(1200)
  await client.evaluate(`(() => {
    const cards = [...document.querySelectorAll('.solid-hole-rim-card')]
    cards.slice(0, 2).forEach((card) => card.querySelector('.solid-hole-rim-toggle')?.click())
    return cards.length
  })()`)
  await sleep(900)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3000)
  log('after apply', JSON.stringify(await client.evaluate(`(() => ({
    log: window.__applyLog ?? null,
    state: window.symcadDebugState?.() ?? null,
  }))()`)))

  // Reopen and press Apply once without changing anything: the document already
  // shows this exact feature, so nothing may be rebuilt or torn.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'reopened', 15000)
  await sleep(1500)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'reapplied', 180000)
  await sleep(3000)
  const afterSecond = await client.evaluate(`(() => ({
    log: (window.__applyLog ?? []).length,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after second apply', JSON.stringify(afterSecond))
  const secondVerts = afterSecond.state?.[0]?.vertices
  if (secondVerts !== 35796) throw new Error(`re-applying an unchanged feature changed the part: ${secondVerts} vertices`)
  log('PASS', 'unchanged re-apply kept the seated part intact')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-400)')) } catch { /* ignore */ }
  process.exit(1)
}
