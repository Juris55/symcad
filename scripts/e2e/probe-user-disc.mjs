import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9417)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad.bak2'
const local = join(root, '.tmp', 'e2e', 'disc-part.symcad')
copyFileSync(source, local)
let client

const shot = async (name) => {
  await sleep(500)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'disc-part')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  const opened = await client.evaluate(`(() => { if (typeof window.symcadDebugOpen !== 'function') return 'no hook'; window.symcadDebugOpen(${JSON.stringify(local)}); return 'called' })()`)
  log('open', opened)
  await sleep(4000)
  // The debug hook loads the document but the start screen is dismissed by the
  // UI wrapper, not by it; Escape closes it.
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(4000)
  const state = await client.evaluate("(() => ({ title: document.querySelector('.document-title-input')?.value, rows: [...document.querySelectorAll('.tree-mesh-name')].map((e) => e.innerText.trim()), verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0], toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()) }))()")
  log('state', JSON.stringify(state))
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('ietilpin|fit')
  await sleep(1200)
  await shot('144-diskas-ar-iegremdejumiem.png')

  // Re-apply the edge feature with the new build: the dialog restores the two
  // outline loops and the seat settings from the document.
  const filletOpen = await clickCommand('^Noapaļot$')
  log('fillet command', filletOpen)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(1500)
  const dialog = await client.evaluate(`(() => ({
    initial: window.__solidInitial ?? null,
    buttons: [...document.querySelectorAll('.solid-feature-edge-picks button')].map((b) => b.innerText.trim()),    edges: document.querySelectorAll('.solid-feature-edge').length,
    on: document.querySelectorAll('.solid-feature-edge.on').length,
    rims: document.querySelectorAll('.solid-hole-rim-card').length,
    seat: (() => { const box = [...document.querySelectorAll('.solid-feature-check')].find((el) => /cauruma malu|hole rim/i.test(el.innerText || '')); const input = box?.querySelector('input[type=checkbox]'); return input ? input.checked : null })(),
  }))()`)
  log('dialog', JSON.stringify(dialog))
  // The user's failing case: clear the edge selection, then Apply. The saved
  // fillet must be restored and rebuilt from the base, not skipped.
  log('clear', await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((b) => /notīrīt|clear/i.test(b.innerText))
    hit?.click()
    return Boolean(hit)
  })()`))
  // Turn the screw-head seat on, so the apply cuts pockets and rounds the rim.
  await client.evaluate(`(() => {
    const box = [...document.querySelectorAll('.solid-feature-check')].find((el) => /cauruma malu|hole rim/i.test(el.innerText || ''))
    const input = box?.querySelector('input[type=checkbox]')
    if (input && !input.checked) input.click()
    return input ? input.checked : null
  })()`)
  await sleep(700)
  // Per-hole seats: switch two holes off, so only six keep their seat.
  const rimToggle = await client.evaluate(`(() => {
    const cards = [...document.querySelectorAll('.solid-hole-rim-card')]
    const off = cards.slice(0, 2).map((card) => {
      card.querySelector('.solid-hole-rim-toggle')?.click()
      return card.dataset.hole
    })
    return { cards: cards.length, off, on: [...document.querySelectorAll('.solid-hole-rim-card[data-seat=on]')].length }
  })()`)
  log('rimToggle', JSON.stringify(rimToggle))
  await sleep(700)
  log('after clear', JSON.stringify(await client.evaluate(`(() => ({
    on: document.querySelectorAll('.solid-feature-edge.on').length,
    edges: document.querySelectorAll('.solid-feature-edge').length,
  }))()`)))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return { verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0], toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()) } })()")
  log('seatDebug', await client.evaluate('JSON.stringify({ ...(window.__seatDebug ?? null), fail: window.__seatFail ?? null, thrown: window.__seatThrown ?? null })'))
  log('edgeDebug', await client.evaluate('JSON.stringify(window.__edgeDebugLog ?? null)'))
  log('after apply', JSON.stringify(after))
  await clickCommand('ietilpin|fit')
  await sleep(1400)
  await shot('145-diskas-augša.png')
  await clickCommand('izometrija|isometric')
  await sleep(1600)
  await shot('146-diskas-izometrija.png')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
