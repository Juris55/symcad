import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Part builder → Box → Noapaļot → Iekšējā (inner radius). Screenshots the
 * result so the corner blend can be judged, not guessed.
 */
const port = Number(process.argv[2] ?? 9467)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const sideName = process.argv[3] === 'outer' ? 'Ārējā' : 'Iekšējā'
const tag = process.argv[3] === 'outer' ? 'areja' : 'iekseja'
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

try {
  const one = await launch(port, 'box-inner')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1500)

  // Create a box from the part builder.
  await clickCommand('^Cietvielas$')
  await sleep(400)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1500)
  log('create part', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part created', 20000)
  await sleep(1500)

  // Select it, open the rounding command, choose INNER and apply.
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('fillet command', await clickCommand('^Noapaļot$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(1200)
  // The dialog starts with no edge picked; select all before choosing the side.
  log('all edges', await clickButton('Visas malas'))
  await sleep(700)
  log('side', await clickButton(sideName))
  await sleep(1200)
  await clickButton('ietilpin|fit')
  await sleep(1200)
  await shot(`166-kaste-${tag}-prieksskats.png`)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3500)
  log('state', JSON.stringify(await client.evaluate('window.symcadDebugState?.() ?? null')))
  await shot(`167-kaste-${tag}-piemerota.png`)
  await clickCommand('izometrija|isometric')
  await sleep(1500)
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
    button?.click(); button?.click(); return true
  })()`)
  await sleep(1200)
  await shot(`168-kaste-${tag}-izometrija.png`)
  log('PASS', 'screenshots written')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
