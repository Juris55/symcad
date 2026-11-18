import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const port = Number(process.argv[2] ?? 9542)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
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
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const state = () => client.evaluate('window.symcadDebugState?.() ?? null')
const summary = async (label) => {
  const data = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
    dialog: !!document.querySelector('.solid-feature-layer'),
  }))()`)
  log(label, JSON.stringify(data))
  return data
}

try {
  const one = await launch(port, 'hole-remove-repro')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)
  const box = await summary('box')

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('hole command', await clickCommand('^Caurums$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(1200)
  log('ring values', JSON.stringify(await client.evaluate(`(() => ({
    counts: [...document.querySelectorAll('.solid-ring-grid input')].map((i) => i.value),
    buttons: [...document.querySelectorAll('.solid-ring-grid .sf-btn')].map((b) => b.innerText.trim()),
    holes: document.querySelectorAll('.solid-hole-row').length,
  }))()`)))
  log('add ring', await client.evaluate("document.querySelector('.solid-ring-grid .sf-btn')?.click() ?? false"))
  await sleep(800)
  log('holes after ring', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  await shot('236-caurums-gredzens.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes applied', 180000)
  await sleep(3000)
  const holed = await summary('holed')

  // Reopen and delete every hole.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[0]?.click(); return rows.length })()")
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog 2', 15000)
  await sleep(1200)
  log('reopen holes', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  log('delete all', await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.solid-hole-delete')]
    for (const button of buttons) button.click()
    return buttons.length
  })()`))
  await sleep(700)
  log('holes after delete', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  await shot('237-caurumi-dzesti.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes removed', 180000)
  await sleep(3000)
  const removed = await summary('removed')

  // Undo the hole removal.
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); return true })()")
  await sleep(1500)
  const undone = await summary('after undo')

  // Thread command and marker count.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('thread command', await clickCommand('^Vītne$'))
  await sleep(1500)
  log('thread dialog', JSON.stringify(await client.evaluate(`(() => ({
    dialog: !!document.querySelector('.settings-modal'),
    rows: document.querySelectorAll('.solid-hole-row').length,
    rings: document.querySelectorAll('[data-thread-ring]').length,
    text: document.body.innerText.slice(-300),
  }))()`)))
  await shot('238-vitne-dialogs.png')

  log('SUMMARY', JSON.stringify({ box: box.verts, holed: holed.verts, removed: removed.verts, undone: undone.verts }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-800)')) } catch { /* ignore */ }
  process.exit(1)
}
