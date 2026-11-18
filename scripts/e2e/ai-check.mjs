import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9385)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(400)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}

const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const checks = []
const check = (name, ok, note) => { checks.push(ok); log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 200)}`) }

let child
try {
  const one = await launch(port, 'ai-check')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  await client.evaluate("(() => { const tabs = [...document.querySelectorAll('.workspace-tab')]; tabs.find((t) => /cietvielas|solid/i.test(t.innerText))?.click(); return true })()")
  await sleep(400)

  for (const [label, shotName] of [['Teksts uz CAD', '29-ai-teksts.png'], ['Rasējuma analīze', '30-ai-rasējums.png']]) {
    const open = await clickText('.su-commandbar-button', label)
    await sleep(600)
    const state = await client.evaluate("(() => ({ open: !!document.querySelector('.ai-modal'), text: (document.querySelector('.ai-modal')?.innerText || '').replace(/\\s+/g, ' ').slice(0, 150) }))()")
    check(`${label} atver AI logu`, open.ok && state.open, state)
    await shot(shotName)
    await client.evaluate("(() => { document.querySelector('.ai-modal .modal-backdrop')?.click(); document.querySelector('.ai-modal header button')?.click(); return true })()")
    await sleep(400)
  }

  await exitChild(child, 0)
  log(`${checks.filter(Boolean).length}/${checks.length} pārbaudes izturētas`)
  process.exit(checks.every(Boolean) ? 0 : 1)
} catch (error) {
  check('Skrējiens pārtraukts', false, String(error))
  try { await shot('99-ai-error.png') } catch { /* ignore */ }
  process.exit(1)
}
