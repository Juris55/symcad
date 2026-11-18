import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** Stress: 55 holes on one plate, applied in one command, must finish cleanly. */
const port = Number(process.argv[2] ?? 9920)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h = document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const setField = (field, value) => client.evaluate(`(() => {
  const input = [...document.querySelectorAll('.solid-feature-layer input[data-field]')].find((node) => (node.getAttribute('data-field') || '') === ${JSON.stringify(field)})
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const tab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[${index}]?.click(); return true })()`)
const state = () => client.evaluate(`(() => {
  const meshes = window.symcadDebugState?.() ?? []
  return JSON.stringify({
    meshes: meshes.map((mesh) => ({ name: mesh.name, vertices: mesh.vertices, holes: mesh.holeFeature?.holes?.length ?? 0 })),
    issues: document.querySelector('.issue-panel')?.innerText ?? '',
  })
})()`)

try {
  const one = await launch(port, 'stress-55-holes')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(900)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await exists('.start-screen')), 'workspace', 30000)
  await sleep(2000)

  if (!(await click('[data-command="primitiveBox"]'))) {
    await click('[data-tab="solid"]')
    await sleep(400)
    await click('[data-command="primitiveBox"]')
  }
  await waitFor(() => exists('.part-builder-modal'), 'builder', 15000)
  await sleep(600)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.filter((b) => /izveidot detaļu|create part/i.test(b.innerText || '')).at(-1) ?? buttons.at(-1)
    hit?.click(); return true
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box', 30000)
  await sleep(1500)

  await click('[data-command="hole"]')
  await waitFor(() => exists('.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(700)
  await tab(1)
  await sleep(300)
  await setField('size', 4)
  await sleep(300)
  await tab(0)
  await sleep(300)

  const started = Date.now()
  let count = 0
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 11; col += 1) {
      if (!(await click('[data-action="new-hole"]'))) throw new Error('no new-hole button')
      await sleep(120)
      const x = -30 + col * 6
      const z = -20 + row * 10
      if (!(await setField('offsetX', x))) throw new Error('no offset X')
      if (!(await setField('offsetZ', z))) throw new Error('no offset Z')
      count += 1
    }
  }
  log('rows added', count, 'in', Date.now() - started, 'ms')
  const rows = await client.evaluate("document.querySelectorAll('.solid-hole-row').length")
  if (rows !== count) throw new Error(`dialog shows ${rows} rows, expected ${count}`)

  const applyAt = Date.now()
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), '55 holes applied', 600000)
  await sleep(2500)
  const elapsed = Date.now() - applyAt
  const result = JSON.parse(await state())
  log('result', JSON.stringify(result), 'apply ms', elapsed)
  if (result.issues) throw new Error(`error panel: ${result.issues.slice(0, 160)}`)
  const mesh = result.meshes[0]
  if (!mesh) throw new Error('the plate disappeared')
  if (mesh.holes !== count) throw new Error(`stored ${mesh.holes} holes, expected ${count}`)
  if (mesh.vertices < 2000) throw new Error(`suspiciously small result: ${mesh.vertices} vertices`)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, 'stress-55-holes.png'), Buffer.from(image.data, 'base64'))
  log('PASS', JSON.stringify({ holes: mesh.holes, vertices: mesh.vertices, applyMs: elapsed }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
