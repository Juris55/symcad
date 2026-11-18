import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9407)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => { results.push({ name, ok, note }); log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 200)}`) }
const shot = async (file) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const rows = () => client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map((e) => e.innerText.trim()))()")
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  hit?.click()
  return !!hit
})()`)
const scrollToTree = () => client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")

try {
  const one = await launch(port, 'convert-tree')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // Drawing cards must already insert trees.
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library')
  await sleep(400)
  await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-preset')].find((el) => /skrējratu korpuss/i.test(el.innerText || '') && !/operāciju/i.test(el.innerText || ''))
    const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
    button?.click()
    return !!button
  })()`)
  await sleep(4000)
  const drawingRows = await rows()
  record('Rasējuma kartīte ievieto koku', drawingRows.length >= 5, drawingRows)
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(800)

  // A part made with the normal Part builder can be converted to a tree.
  await clickText('.su-commandbar-button', 'Zobrats')
  await sleep(600)
  const modal = await client.evaluate("!!document.querySelector('.part-builder-modal')")
  if (modal) {
    await clickText('.part-builder-modal button', 'izveidot')
    await sleep(2500)
  }
  const beforeRows = await rows()
  const actions = await client.evaluate("(() => [...document.querySelectorAll('.property-action')].map((b) => (b.innerText || '').trim()))()")
  log('property actions', JSON.stringify(actions))
  await client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")
  await sleep(300)
  const convertClick = await client.evaluate("(() => { const hit = [...document.querySelectorAll('.property-action')].find((b) => /oper|feature tree|convert/i.test(b.innerText || '')); hit?.click(); return !!hit })()")
  log('convert click', convertClick)
  await sleep(2500)
  const afterRows = await rows()
  record('Ženeratoru var pārvērst kokā', modal && beforeRows.length === 0 && afterRows.length >= 1, { modal, beforeRows, afterRows })
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1200)
  await scrollToTree()
  await sleep(300)
  await shot('60-parvert-par-koku.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-convert-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
