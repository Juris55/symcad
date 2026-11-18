import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, exitChild, waitFor, log, root } from './lib.mjs'

/**
 * Countersunk seats around shaped holes.
 *
 * Three plates side by side, one hole each: a hexagon, a square and a round
 * bore. The head is wider than the hole in every case, but the square's corners
 * reach past its seat, which is the case the seat had to learn about. Run with
 * a tag so the same scene can be photographed before and after a geometry fix.
 */
const port = Number(process.argv[2] ?? 9494)
const tag = process.argv[3] ?? 'pec'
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
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)})
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => (el.innerText || '').trim() === ${JSON.stringify(text)})
  if (!hit) return false
  hit.click()
  return true
})()`)
/** Dialog fields commit on change; Enter applies the whole feature. */
const typeField = (selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
/** Property rows commit on Enter or blur. */
const typeInto = (selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  return true
})()`)
const verts = async () => {
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}

const createBox = async () => {
  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(500)
    await clickTitle('^Kaste$')
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(600)
  if (!(await clickTitle('^(Izveidot detaļu|Create part)$'))) throw new Error('no create button in the part builder')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created', 20000)
  await sleep(1100)
}

/** One hole in the selected plate: shape, countersunk head, applied straight away. */
const cutHole = async ({ shape, width, head, depth }) => {
  await click('[data-tab="solid"]')
  await sleep(250)
  if (!(await click('[data-command="hole"]'))) throw new Error('no hole command')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(500)
  if (!(await clickText('.solid-tabs button', 'Caurums'))) throw new Error('no shape tab')
  await sleep(350)
  if (!(await clickText('.solid-shape-segment button', shape))) throw new Error(`no ${shape} shape button`)
  await sleep(350)
  if (shape !== 'Apaļš') {
    if (!(await typeField('.solid-hole-shape-sizes input', width))) throw new Error('no shape width field')
    await sleep(250)
    await client.evaluate(`(() => {
      const input = [...document.querySelectorAll('.solid-hole-shape-sizes input')][1]
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, '${width}')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(250)
  }
  if (!(await clickText('.solid-feature-layer button', 'Konusiegremdējums'))) throw new Error('no countersink button')
  await sleep(350)
  if (!(await typeField('.solid-feature-layer [data-field="headDiameter"]', head))) throw new Error('no head diameter field')
  await sleep(200)
  if (!(await typeField('.solid-feature-layer [data-field="headDepth"]', depth))) throw new Error('no head depth field')
  await sleep(300)
  if (!(await click('.solid-feature-layer .sf-btn.accent'))) throw new Error('no apply button')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole applied', 90000)
  await sleep(2200)
}

try {
  const one = await launch(port, `hole-seat-${tag}`)
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(800)

  // Hexagon: its corners sit inside a 50 mm head, so the seat covers the bore.
  await createBox()
  await cutHole({ shape: 'Sešstūris', width: 30, head: 50, depth: 6 })
  log('hex with seat', await verts())

  // Square with a head wide enough for its corners.
  await createBox()
  await typeInto('.property-row[data-property="position-x"] input', 100)
  await sleep(600)
  await cutHole({ shape: 'Kvadrāts', width: 30, head: 50, depth: 6 })
  log('square with seat', await verts())

  // Square whose head is narrower than its corners: a round seat would cut the
  // corners off, so it has to be left out.
  await createBox()
  await typeInto('.property-row[data-property="position-x"] input', 200)
  await sleep(600)
  await cutHole({ shape: 'Kvadrāts', width: 30, head: 40, depth: 5 })
  log('square without seat', await verts())

  // Round control: the same 50 mm countersink on a plain bore.
  await createBox()
  await typeInto('.property-row[data-property="position-x"] input', 300)
  await sleep(600)
  await cutHole({ shape: 'Apaļš', width: 30, head: 50, depth: 6 })
  log('round with seat', await verts())

  await click('[data-command="viewIso3d"]')
  await sleep(600)
  await click('[data-command="fitView"]')
  await sleep(1800)
  await shot(`0173-caurumu-ligzdas-${tag}.png`)

  // From above the outlines are unambiguous: hexagon, square, round bore.
  for (const command of ['viewBaseXz', 'top', 'viewTop']) {
    if (await click(`[data-command="${command}"]`)) { log('view command', command); break }
  }
  await sleep(900)
  await click('[data-command="fitView"]')
  await sleep(1500)
  await shot(`0173-caurumu-ligzdas-virsas-${tag}.png`)
  log('PASS', tag)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  try { await shot(`0173-caurumu-ligzdas-${tag}-fail.png`) } catch { /* ignore */ }
  process.exit(1)
}
