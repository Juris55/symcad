import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9600
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
let child
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 240))
}
const click = (selector) => client.evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const text = (selector) => client.evaluate(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`)
const shot = async (name) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}
const start = async () => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists('.start-screen'), 'start', 15000)
  await sleep(500)
}

try {
  const one = await launch(port, 'new-part')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(650)

  await click('[data-action="card-new-part"]')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(700)
  const empty = await client.evaluate(`(() => ({
    meshes: document.querySelectorAll('.tree-mesh').length,
    basePlate: [...document.querySelectorAll('.tree-row')].some((row) => /Base plate|Pamatne|Основание|Grundplatte|Pagrindas|Alus/i.test(row.innerText || '')),
    holePattern: [...document.querySelectorAll('.tree-row')].some((row) => /Hole pattern|Caurumu|Ряд отверстий|Bohrungsmuster|Angų|Aukude/i.test(row.innerText || '')),
    hint: document.querySelector('.tree-empty-start')?.innerText ?? '',
    docName: document.querySelector('.tree-root')?.innerText ?? '',
  }))()`)
  record('Jauna detaļa atveras bez demo plāksnes', empty.meshes === 0 && !empty.basePlate && !empty.holePattern, empty)
  record('Tukšajā kokā redzami sākuma soļi', /skici|Skizze|эскиз|eskiz|visand|эскиз/i.test(empty.hint), empty.hint)
  await shot('74-jauna-detala-tuksa.png')

  await click('[data-action="tree-create-sketch"]')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch from empty tree', 15000)
  record('No tukša koka var sākt skici', true)
  await client.evaluate("(() => { const icons=[...document.querySelectorAll('.sketch-icon')]; icons[icons.length-1]?.click(); return true })()")
  await sleep(500)

  await start()
  await click('[data-action="card-new-part"]')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace 2')
  await sleep(500)
  await click('[data-action="tree-part-builder"]')
  await waitFor(async () => await exists('.part-builder-modal'), 'part builder from empty tree')
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'part created')
  await sleep(1200)
  const nested = await client.evaluate(`(() => ({
    steps: document.querySelectorAll('.tree-feature-list .tree-feature-row').length,
    propertiesSteps: document.querySelectorAll('.property-section .pb-step-list li').length,
    demo: [...document.querySelectorAll('.tree-row')].some((row) => /Base plate|Hole pattern/i.test(row.innerText || '')),
  }))()`)
  record('Jaunas detaļas koks parāda tās soļus kreisajā panelī', nested.steps > 0 && nested.propertiesSteps === 0 && !nested.demo, nested)
  await shot('75-jauna-detala-ar-koku.png')

  await start()
  await click('[data-action="card-new-assembly"]')
  await waitFor(async () => !(await exists('.start-screen')), 'assembly')
  await sleep(600)
  const assembly = await client.evaluate(`(() => ({
    empty: Boolean(document.querySelector('.tree-empty-start')),
    insert: Boolean(document.querySelector('[data-tab="insert"].selected')),
    meshes: document.querySelectorAll('.tree-mesh').length,
  }))()`)
  record('Jauna montāža ir tukša un atver Insert', assembly.empty && assembly.insert && assembly.meshes === 0, assembly)

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 8000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  try { if (client) await shot('99-jauna-detala-error.png') } catch { /* ignore */ }
  if (child) await exitChild(child, 2500)
  killApp(port)
  process.exit(1)
}
