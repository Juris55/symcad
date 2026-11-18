import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const port = Number(process.argv[2] ?? 9532)
const sides = Number(process.argv[3] ?? 4)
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
  return hits.length
})()`)
const clickFirstRow = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const row = [...document.querySelectorAll('.solid-feature-edge')].find((b) => re.test((b.innerText || '').replace(/\\s+/g, ' ')))
  if (!row) return null
  row.click()
  return (row.innerText || '').replace(/\\s+/g, ' ')
})()`)
const rows = () => client.evaluate(`(() => [...document.querySelectorAll('.solid-feature-edge')].map((b) => (b.innerText || '').replace(/\\s+/g, ' ').split(' mm')[0]))()`)
const setRadius = async (value) => {
  const result = await client.evaluate(`(() => {
    const input = document.querySelector('.solid-feature-field input[data-field="size"]')
    if (!input) return null
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return input.value
  })()`)
  log('radius', result)
  await sleep(300)
}
const apply = async (label, shotName) => {
  await sleep(700)
  if (shotName) await shot(shotName)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `${label} applied`, 180000)
  await sleep(2500)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    prismLog: (window.__prismLog ?? []).slice(-8),
    state: window.symcadDebugState?.() ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }))()`)
  log(label, JSON.stringify(state))
  return state
}
const openRounding = async (command = '^Noapaļot$') => {
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[0]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand(command)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(900)
  await client.evaluate("document.querySelector('.solid-feature-edge-picks .clear')?.click()")
}

try {
  const one = await launch(port, `prism-${sides}`)
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('prism', await clickCommand('^Prizma$'))
  await sleep(1300)
  for (let index = 0; index < 10; index += 1) {
    const current = Number(await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
    if (current === sides) break
    await client.evaluate(`document.querySelector('button[aria-label="Skaldnes ${current < sides ? '+' : '-'}"]')?.click()`)
    await sleep(220)
  }
  log('sides', await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'part', 20000)
  await sleep(900)

  await openRounding()
  log('rows', JSON.stringify(await rows()))
  await setRadius(8)
  log('side rows', await clickRows('40\\.0 mm'))
  log('side inner', await clickSide('Iekšējā'))
  const sideInner = await apply('side-inner', `230-${sides}-prizma-sanmalas-ieksejas.png`)

  await openRounding()
  await setRadius(8)
  log('side outer rows', await clickRows('40\\.0 mm'))
  log('side outer', await clickSide('Ārējā'))
  const sideOuter = await apply('side-outer', `234-${sides}-prizma-sanmalas-arejas.png`)

  await openRounding()
  await setRadius(8)
  log('all inner group', await clickGroup('Visas malas'))
  log('all inner side', await clickSide('Iekšējā'))
  const allInner = await apply('all-inner', `231-${sides}-prizma-visas-ieksejas.png`)

  await openRounding()
  await setRadius(8)
  log('all outer group', await clickGroup('Visas malas'))
  log('all outer side', await clickSide('Ārējā'))
  const allOuter = await apply('all-outer', `232-${sides}-prizma-visas-arejas.png`)

  await openRounding('^Šķautņot$')
  await setRadius(8)
  log('chamfer group', await clickGroup('Visas malas'))
  log('chamfer side', await clickSide('Ārējā'))
  const allChamfer = await apply('all-chamfer', `233-${sides}-prizma-visas-skautnes.png`)

  await openRounding()
  await setRadius(5)
  log('one side row', await clickFirstRow('40\\.0 mm'))
  log('one side inner', await clickSide('Iekšējā'))
  const oneSide = await apply('one-side-inner', `235-${sides}-prizma-viena-sanmala-ieksejas.png`)

  log('SUMMARY', JSON.stringify({
    sideInner: sideInner.state?.[0]?.edgeFeature?.edges ?? null,
    sideInnerVerts: sideInner.verts,
    sideOuter: sideOuter.state?.[0]?.edgeFeature?.edges ?? null,
    sideOuterVerts: sideOuter.verts,
    allInner: allInner.state?.[0]?.edgeFeature?.edges ?? null,
    allInnerVerts: allInner.verts,
    allOuterVerts: allOuter.verts,
    allChamfer: allChamfer.state?.[0]?.edgeFeature?.kind ?? null,
    allChamferVerts: allChamfer.verts,
    oneSide: oneSide.state?.[0]?.edgeFeature?.edges ?? null,
    oneSideVerts: oneSide.verts,
    toasts: [...sideInner.toasts, ...sideOuter.toasts, ...allInner.toasts, ...allOuter.toasts, ...allChamfer.toasts, ...oneSide.toasts],
  }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-800)')) } catch { /* ignore */ }
  process.exit(1)
}
