import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The hinge preset: insert a hinge from the library, then press one button to
 * put it on a box edge and mark its screw holes on the box.
 */
const port = Number(process.argv[2] ?? 9493)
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
const state = () => client.evaluate('JSON.stringify(window.symcadDebugState?.() ?? [])')
const clickCommand = (key) => client.evaluate(`(() => {
  const hit = document.querySelector('[data-command="${key}"]')
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickText = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

const setSelect = (label, value) => client.evaluate(`(() => {
  const select = [...document.querySelectorAll('.property-row select')].find((s) => (s.getAttribute('aria-label') || '').includes(${JSON.stringify(label)}))
  if (!select) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
  setter.call(select, ${JSON.stringify(value)})
  select.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const setNumber = (label, value) => client.evaluate(`(() => {
  const row = [...document.querySelectorAll('.property-row')].find((r) => (r.querySelector('span')?.innerText || '').includes(${JSON.stringify(label)}))
  const input = row?.querySelector('input')
  if (!input) return false
  input.focus()
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  return true
})()`)

try {
  const one = await launch(port, 'hinge-mount')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1000)

  if (!(await clickCommand('primitiveBox'))) {
    await clickText('^Cietvielas$')
    await sleep(400)
    log('box command', await clickText('^Kaste$'))
  }
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.part-builder, .settings-modal')")), 'builder', 15000)
  await sleep(800)
  log('create box', await clickText('Izveidot detaļu'))
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.tree-mesh-name')")), 'box created', 30000)
  await sleep(1200)

  const opened = await client.evaluate(`(() => {
    const byTitle = [...document.querySelectorAll('button')].find((b) => /bibliot|library/i.test(b.title || ''))
    if (byTitle) { byTitle.click(); return 'title' }
    return ''
  })()`)
  log('library opened via', opened)
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.library-modal')")), 'library modal', 15000)
  await sleep(700)
  const inserted = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.library-card')].find((c) => /eņģ/i.test(c.innerText))
    if (!card) return ''
    card.querySelector('.library-card-actions button')?.click()
    return card.querySelector('strong')?.innerText ?? ''
  })()`)
  log('inserted', inserted)
  if (!inserted) throw new Error('no hinge card in the library')
  await waitFor(async () => JSON.parse(await state()).length === 2, 'two bodies', 20000)
  await sleep(1200)

  const before = JSON.parse(await state())
  const box = before.find((mesh) => mesh.generator?.kind === 'box')
  const hinge = before.find((mesh) => mesh.generator?.kind === 'hinge')
  if (!box || !hinge) throw new Error(`missing bodies: ${JSON.stringify(before)}`)
  const top = box.position[1] + (box.min[1] + box.size[1]) * box.scale[1]
  const rear = box.position[2] + box.min[2] * box.scale[2]

  // One button: mount on the rear edge.
  const mounted = await client.evaluate(`(() => {
    const row = document.querySelector('.hinge-mount-row')
    if (!row) return 'no row'
    const hit = [...row.querySelectorAll('button')].find((b) => /Aizmugure/.test(b.innerText))
    if (!hit) return [...row.querySelectorAll('button')].map((b) => b.innerText).join(',')
    hit.click()
    return 'clicked'
  })()`)
  log('mount', mounted)
  if (mounted !== 'clicked') throw new Error(`mount button: ${mounted}`)
  await sleep(2500)

  const after = JSON.parse(await state())
  const movedHinge = after.find((mesh) => mesh.generator?.kind === 'hinge')
  const markedBox = after.find((mesh) => mesh.generator?.kind === 'box')
  log('hinge after mount', JSON.stringify(movedHinge.position), 'expected', JSON.stringify([0, top, rear]))
  log('marks', JSON.stringify(markedBox.holeFeature?.holes ?? []))
  const near = (a, b) => Math.abs(a - b) < 0.02
  if (!near(movedHinge.position[1], top)) throw new Error(`hinge not on the top edge: ${movedHinge.position[1]} vs ${top}`)
  if (!near(movedHinge.position[2], rear)) throw new Error(`hinge not on the rear edge: ${movedHinge.position[2]} vs ${rear}`)
  const marks = markedBox.holeFeature?.holes ?? []
  if (marks.length !== 2) throw new Error(`expected two screw marks, got ${marks.length}`)
  if (markedBox.vertices <= 24) throw new Error('the box was not re-cut')
  const toasts = await client.evaluate(`(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()))()`)
  log('toasts', JSON.stringify(toasts))
  if (!toasts.some((text) => text.includes('2 skr')) ) throw new Error(`mount message missing: ${JSON.stringify(toasts)}`)

  await clickCommand('fitView')
  await sleep(1200)
  await shot('0171-enge-uz-malas-poga.png')

  const combined = await clickCommand('booleanUnion')
  log('combine clicked', combined)
  await waitFor(async () => JSON.parse(await state()).length === 1, 'bodies combined', 90000)
  await sleep(1500)
  const merged = JSON.parse(await state())[0]
  log('merged', JSON.stringify({ vertices: merged.vertices, size: merged.size }))
  if (merged.size[0] < 80 * 0.8 / 25) throw new Error(`merged body is only the hinge: ${JSON.stringify(merged.size)}`)
  await clickCommand('fitView')
  await sleep(1500)
  await shot('0171-enge-uz-malas-savienota.png')

  // The merged body must still be a hinge, not a dead triangle soup.
  log('merged generator', JSON.stringify(merged.generator))
  if (merged.generator?.kind !== 'hinge') throw new Error('the combined body lost its hinge parameters')
  const typed = await setSelect('Tips', 'piano')
  log('type change', typed)
  if (!typed) throw new Error('no hinge type picker in the properties panel')
  await waitFor(async () => {
    const [entry] = JSON.parse(await state())
    return entry.generator?.meta?.type === 'piano' && entry.vertices !== merged.vertices
  }, 'hinge type rebuilt', 90000)
  const piano = JSON.parse(await state())[0]
  log('piano', JSON.stringify({ vertices: piano.vertices, size: piano.size, type: piano.generator?.meta?.type }))
  await clickCommand('fitView')
  await sleep(1200)
  await shot('0172-enge-klavieru-tips.png')

  // Screw count is a plain parameter of the same editable joint.
  const screws = await setNumber('Skrūves uz atloku', 4)
  log('screws change', screws)
  await waitFor(async () => {
    const [entry] = JSON.parse(await state())
    return entry.generator?.params?.screws === 4 && entry.vertices !== piano.vertices
  }, 'screw count rebuilt', 90000)
  const four = JSON.parse(await state())[0]
  log('four screws', JSON.stringify({ vertices: four.vertices, screws: four.generator?.params?.screws, type: four.generator?.meta?.type }))
  await clickCommand('fitView')
  await sleep(1200)
  await shot('0172-enge-cetri-skruves.png')
  log('PASS')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  try { await shot('0171-enge-uz-malas-fail.png') } catch { /* ignore */ }
  process.exit(1)
}
