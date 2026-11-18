import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Prism: all edges and the vertical side edges, 6 and 4 sides. */
const port = Number(process.argv[2] ?? 9519)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(600)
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
const clickGroup = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const button = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((b) => re.test((b.innerText || '').trim()))
  if (!button) return null
  button.click()
  return (button.innerText || '').replace(/\\s+/g, ' ')
})()`)
const clickSide = (value) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(value)}, 'i')
  const button = [...document.querySelectorAll('.solid-feature-segment button')].find((b) => re.test((b.innerText || '').trim()))
  if (!button) return null
  button.click()
  return (button.innerText || '').trim()
})()`)
const clickRows = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hits = [...document.querySelectorAll('.solid-feature-edge')].filter((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  for (const row of hits) row.click()
  return hits.map((row) => (row.innerText || '').replace(/\\s+/g, ' '))
})()`)
const rows = () => client.evaluate(`(() => [...document.querySelectorAll('.solid-feature-edge')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ')))()`)
const selected = () => client.evaluate("document.querySelectorAll('.solid-feature-edge.on').length")
const apply = async (label, shotName) => {
  await sleep(800)
  if (shotName) await shot(shotName)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(3000)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    debug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    prismLog: (window.__prismLog ?? []).slice(-12),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log(label, JSON.stringify(state))
  return state
}
const reopen = async (command = '^Noapaļot$') => {
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[0]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand(command)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")
}
const createPrism = async (sides) => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('prism', await clickCommand('^Prizma$'))
  await sleep(1300)
  if (sides) {
    // Use the stepper buttons: setting the controlled input value from CDP does
    // not always commit through React's draft state.
    let current = Number(await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
    while (current > sides) {
      await client.evaluate("document.querySelector('button[aria-label=\"Skaldnes -\"]')?.click()")
      await sleep(250)
      current -= 1
    }
    while (current < sides) {
      await client.evaluate("document.querySelector('button[aria-label=\"Skaldnes +\"]')?.click()")
      await sleep(250)
      current += 1
    }
    log('sides set', await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
    await sleep(500)
  }
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part', 20000)
  await sleep(900)
}

try {
  const one = await launch(port, 'prism-sides')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  // --- Hexagonal prism ----------------------------------------------------
  await createPrism(6)
  await reopen()
  log('hex rows', JSON.stringify(await rows()))
  log('hex side rows', JSON.stringify(await clickRows('40\\.0 mm')))
  log('hex side count', await selected())
  log('hex side inner', await clickSide('Iekšējā'))
  const hexSidesInner = await apply('hex-sides-inner', '218-prizma-sanmalas-ieksejas.png')

  await reopen()
  log('hex all', await clickGroup('Visas malas'))
  log('hex all inner', await clickSide('Iekšējā'))
  const hexAllInner = await apply('hex-all-inner', '219-prizma-visas-ieksejas.png')

  await reopen()
  log('hex all outer', await clickGroup('Visas malas'))
  log('hex outer', await clickSide('Ārējā'))
  const hexAllOuter = await apply('hex-all-outer', '220-prizma-visas-arejas.png')

  // --- Square prism -------------------------------------------------------
  await createPrism(4)
  await reopen()
  log('square rows', JSON.stringify(await rows()))
  log('square all', await clickGroup('Visas malas'))
  log('square inner', await clickSide('Iekšējā'))
  const squareAllInner = await apply('square-all-inner', '221-kvadrata-prizma-visas-ieksejas.png')

  await reopen()
  log('square side rows', JSON.stringify(await clickRows('40\\.0 mm')))
  log('square side inner', await clickSide('Iekšējā'))
  const squareSidesInner = await apply('square-sides-inner', '222-kvadrata-prizma-sanmalas-ieksejas.png')

  // Chamfer all on the square prism
  await reopen('^Šķautņot$')
  log('square chamfer all', await clickGroup('Visas malas'))
  log('square chamfer side', await clickSide('Ārējā'))
  const squareChamfer = await apply('square-all-chamfer', '223-kvadrata-prizma-visas-skautnes.png')

  log('PASS', JSON.stringify({
    hexSidesInner: hexSidesInner.state?.[0]?.edgeFeature?.edges,
    hexAllInner: hexAllInner.state?.[0]?.edgeFeature?.edges,
    hexAllOuter: hexAllOuter.state?.[0]?.edgeFeature?.edges,
    squareAllInner: squareAllInner.state?.[0]?.edgeFeature?.edges,
    squareSidesInner: squareSidesInner.state?.[0]?.edgeFeature?.edges,
    squareChamfer: squareChamfer.state?.[0]?.edgeFeature?.edges,
  }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-800)')) } catch { /* ignore */ }
  process.exit(1)
}
