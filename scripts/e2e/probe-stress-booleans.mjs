import { launch, waitFor, exitChild, log } from './lib.mjs'

/** Stress: cut → union → intersect on the results of the previous operation. */
const port = Number(process.argv[2] ?? 9930)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h = document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const clickText = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click(); return true
})()`)
const state = () => client.evaluate(`(() => {
  const meshes = window.symcadDebugState?.() ?? []
  return JSON.stringify({
    meshes: meshes.map((mesh) => ({ name: mesh.name, vertices: mesh.vertices })),
    issues: document.querySelector('.issue-panel')?.innerText ?? '',
    toasts: [...document.querySelectorAll('.toast-message')].map((el) => el.innerText.trim()),
  })
})()`)

const create = async (command) => {
  if (!(await click(`[data-command="${command}"]`))) {
    await client.evaluate("document.querySelector('[data-tab=\"solid\"]')?.click()")
    await sleep(400)
    if (!(await click(`[data-command="${command}"]`))) throw new Error(`no command ${command}`)
  }
  await waitFor(() => exists('.part-builder-modal'), `${command} builder`, 15000)
  await sleep(600)
  // Start every stress-test primitive on the bed so the bodies overlap and
  // the boolean operations actually intersect. New parts normally stack on
  // top of the previous one, which would leave a tangent but empty overlap.
  await client.evaluate(`(() => {
    const onBed = [...document.querySelectorAll('.part-builder-modal button.pb-chip')].find((b) => !b.closest('.pb-chips'))
    onBed?.click(); return Boolean(onBed)
  })()`)
  await sleep(150)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.filter((b) => /izveidot detaļu|create part/i.test(b.innerText || '')).at(-1) ?? buttons.at(-1)
    hit?.click(); return true
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), `${command} created`, 30000)
  await sleep(1400)
}
const boolean = async (command, expectedName) => {
  if (!(await click(`[data-command="${command}"]`))) throw new Error(`no command ${command}`)
  await sleep(1500)
  await waitFor(async () => {
    const result = JSON.parse(await state())
    return result.meshes.length === 1
  }, `${command} result`, 180000)
  await sleep(1800)
  const result = JSON.parse(await state())
  log(command, JSON.stringify(result))
  if (result.issues) throw new Error(`${command} raised: ${result.issues.slice(0, 160)}`)
  if (result.meshes.length !== 1) throw new Error(`${command} left ${result.meshes.length} meshes`)
  if (result.meshes[0].vertices < 100) throw new Error(`${command} produced ${result.meshes[0].vertices} vertices`)
  if (!result.meshes[0].name.toLowerCase().includes(expectedName.toLowerCase())) {
    throw new Error(`${command} result is named ${result.meshes[0].name}`)
  }
  return result.meshes[0]
}

try {
  const one = await launch(port, 'stress-booleans')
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

  await create('primitiveBox')
  await create('cylinder')
  const cut = await boolean('booleanCut', 'Nogriezt')
  await create('sphere')
  const union = await boolean('booleanUnion', 'Apvienot')
  await create('primitiveBox')
  const intersect = await boolean('booleanIntersect', 'Krustot')

  log('PASS', JSON.stringify({ cut: cut.vertices, union: union.vertices, intersect: intersect.vertices }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('state', await state()) } catch { /* ignore */ }
  process.exit(1)
}
