import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9401)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => { results.push({ name, ok, note }); log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 220)}`) }
const shot = async (file) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const rows = () => client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map((e) => e.innerText.trim()))()")
const scrollToTree = () => client.evaluate("(() => { document.querySelector('.feature-tree')?.scrollIntoView({ block: 'start' }); return true })()")
const verts = async () => {
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}

try {
  const one = await launch(port, 'feature-tree')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library')
  await sleep(400)
  const inserted = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-preset')].find((el) => /elektronikas k?rba/i.test(el.innerText || ''))
    const button = card && [...card.querySelectorAll('button')].find((b) => /ievietot/i.test(b.innerText || ''))
    button?.click()
    return !!button
  })()`)
  await sleep(3500)
  const initial = await rows()
  record('Feature tree ievietots', inserted && initial.length >= 12, { inserted, steps: initial.length })
  await scrollToTree()
  await sleep(400)
  await shot('51-feature-tree.png')

  const before = await verts()
  const deleted = await client.evaluate("(() => { const list = [...document.querySelectorAll('.ft-row')]; const row = list[list.length - 1]; const buttons = [...row.querySelectorAll('button')]; buttons[buttons.length - 1]?.click(); return true })()")
  await sleep(2500)
  const afterDelete = await rows()
  const vertsAfter = await verts()
  record('Soli var izdzÄ“st', deleted && afterDelete.length === initial.length - 1 && vertsAfter !== before, { before, vertsAfter, steps: afterDelete.length })
  await shot('52-feature-tree-dzests.png')

  // Move the unique Ć20 panel hole one step up and verify its index changed.
  const indexOfHole = await client.evaluate("(() => [...document.querySelectorAll('.ft-row')].findIndex((row) => /Ć20/.test(row.innerText || '')))()")
  const moved = await client.evaluate(`(() => {
    const list = [...document.querySelectorAll('.ft-row')]
    const index = list.findIndex((row) => /Ć20/.test(row.innerText || ''))
    if (index < 0) return false
    const buttons = [...list[index].querySelectorAll('button')]
    buttons[1]?.click()
    return true
  })()`)
  await sleep(2500)
  const newIndex = await client.evaluate("(() => [...document.querySelectorAll('.ft-row')].findIndex((row) => /Ć20/.test(row.innerText || '')))()")
  record('Soli var pÄrkÄrtot', moved && newIndex === indexOfHole - 1, { from: indexOfHole, to: newIndex })
  await scrollToTree()
  await sleep(300)
  await shot('53-feature-tree-parcelts.png')

  // Edit the base size from the tree.
  const beforeSize = await verts()
  await client.evaluate("(() => { document.querySelector('.ft-row .ft-main')?.click(); return true })()")
  await sleep(400)
  const changed = await client.evaluate(`(() => {
    const input = [...document.querySelectorAll('.ft-params input')].find((el) => /length/i.test(el.getAttribute('aria-label') || ''))
    if (!input) return { ok: false }
    input.focus()
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '200')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.blur()
    return { ok: true }
  })()`)
  await sleep(2500)
  const afterSize = await verts()
  record('Soli var mainÄ«t izmÄ“ru', changed.ok && afterSize !== beforeSize, { beforeSize, afterSize })
  await scrollToTree()
  await sleep(300)
  await shot('54-feature-tree-izmÄ“rs.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pÄrbaudes izturÄ“tas${failed.length ? ` Ā· kÄ¼Å«das: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('SkrÄ“jiens pÄrtraukts', false, String(error))
  if (client) { try { await shot('99-feature-tree-error.png') } catch { /* ignore */ } }
  process.exit(1)
}

