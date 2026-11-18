import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9405)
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
const verts = async () => {
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}
const insert = async (pattern) => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library')
  await sleep(400)
  const ok = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-preset')].find((el) => new RegExp(${JSON.stringify(pattern)}, 'i').test(el.innerText || ''))
    const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
    button?.click()
    return !!button
  })()`)
  await sleep(3000)
  return ok
}
const scrollToTree = () => client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")
const fit = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1400)
}

try {
  const one = await launch(port, 'all-trees')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // Pulley: 5 steps, delete the groove pattern.
  await insert('3 rievu skriemelis')
  const pulleyRows = await rows()
  record('Skriemelis ir operāciju koks', pulleyRows.length >= 5 && pulleyRows.some((r) => /Rievu/i.test(r)), pulleyRows)
  const before = await verts()
  await client.evaluate(`(() => {
    const index = [...document.querySelectorAll('.ft-row')].findIndex((row) => /Rievu raksts/i.test(row.innerText || ''))
    if (index < 0) return false
    const buttons = [...document.querySelectorAll('.ft-row')][index].querySelectorAll('button')
    buttons[buttons.length - 1]?.click()
    return true
  })()`)
  await sleep(2500)
  const after = await verts()
  record('Skriemeļa rievas var izdzēst', after !== before, { before, after })
  await fit()
  await scrollToTree()
  await sleep(400)
  await shot('58-skriemelis-feature-tree.png')
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(800)

  // Gear: a gear profile step that can be edited.
  await insert('cilindriskais zobrats')
  const gearRows = await rows()
  record('Zobrats ir operāciju koks', gearRows.length >= 1 && gearRows.some((r) => /profils/i.test(r)), gearRows)
  const gearBefore = await verts()
  await client.evaluate(`(async () => {
    document.querySelector('.ft-row .ft-main')?.click()
    await new Promise((r) => setTimeout(r, 300))
    const input = [...document.querySelectorAll('.ft-params input')].find((el) => /teeth/i.test(el.getAttribute('aria-label') || ''))
    if (!input) return false
    input.focus()
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '30')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
    return true
  })()`)
  await sleep(2200)
  const gearAfter = await verts()
  record('Zobrata zobu skaits maināms kokā', gearAfter !== gearBefore, { gearBefore, gearAfter })
  await fit()
  await scrollToTree()
  await sleep(400)
  await shot('59-zobrats-feature-tree.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-all-trees-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
