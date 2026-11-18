import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Mark only the horizontal edges of a generated box (all except the four
 * vertical ones) and check that Apply treats exactly those — the vertical
 * corners must stay sharp/unmarked.
 */
const port = Number(process.argv[2] ?? 9479)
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

try {
  const one = await launch(port, 'box-horiz')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(400)
  log('box', await clickCommand('^Kaste$'))
  await sleep(1500)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part created', 20000)
  await sleep(1200)

  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(500)
  log('fillet', await clickCommand('^Noapaļot$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1200)

  // Mark every edge whose length is 80 or 60 mm — the four vertical ones are 20.
  const picked = await client.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.solid-feature-edge')]
    const chosen = []
    for (const row of rows) {
      const text = (row.innerText || '').replace(/\\s+/g, ' ')
      const match = /(\\d+(?:\\.\\d+)?) mm/.exec(text)
      if (!match) continue
      if (Number(match[1]) < 25) continue
      row.click()
      chosen.push(text)
    }
    return { rows: rows.length, chosen: chosen.length }
  })()`)
  log('picked horizontal', JSON.stringify(picked))
  await sleep(900)
  log('side inner', await clickButton('Iekšējā'))
  await sleep(1500)
  await shot('171-kaste-tikai-horizontalas-atzimetas.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  const stored = after.state?.[0]?.edgeFeature
  if (!stored) throw new Error('no edge feature after apply')
  if (stored.edges === 12) throw new Error('Apply treated all twelve edges although only the horizontal ones were marked')
  if (stored.edges !== picked.chosen) throw new Error(`stored ${stored.edges} edges, marked ${picked.chosen}`)
  await clickCommand('ietilpin|fit')
  await sleep(1500)
  await shot('172-kaste-tikai-horizontalas-piemerotas.png')
  log('PASS', `only ${stored.edges} marked edges were treated`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
