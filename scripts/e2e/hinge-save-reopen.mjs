import { writeFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, exitChild, log, ps, outDir, root } from './lib.mjs'

/**
 * A hinge united with a box stays editable across a document save.
 *
 * The union is stored as the box plus the hinge's placement, so the saved file
 * has to carry both: reopen it, change the hinge type and the screw count, and
 * the joint is rebuilt instead of sitting there as a dead triangle soup.
 */
const port = Number(process.argv[2] ?? 9503)
const shotsDir = join(root, 'docs', 'screenshots')
const docsDir = join(outDir, 'docs-hinge-save')
mkdirSync(shotsDir, { recursive: true })
mkdirSync(docsDir, { recursive: true })
for (const file of readdirSync(docsDir)) if (file.endsWith('.symcad')) rmSync(join(docsDir, file), { force: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(600)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const state = () => client.evaluate('JSON.stringify(window.symcadDebugState?.() ?? [])')
const modKey = (key, code) => client.evaluate(`(() => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, code: ${JSON.stringify(code)}, ctrlKey: true, bubbles: true, cancelable: true }))
  return true
})()`)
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
const deferredClick = (selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  setTimeout(() => hit.click(), 0)
  return true
})()`)
const deferredSelect = (label, value) => client.evaluate(`(() => {
  const select = [...document.querySelectorAll('.property-row select')].find((s) => (s.getAttribute('aria-label') || '').includes(${JSON.stringify(label)}))
  if (!select) return false
  setTimeout(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(value)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }, 0)
  return true
})()`)
const deferredNumber = (label, value) => client.evaluate(`(() => {
  const row = [...document.querySelectorAll('.property-row')].find((r) => (r.querySelector('span')?.innerText || '').includes(${JSON.stringify(label)}))
  const input = row?.querySelector('input')
  if (!input) return false
  setTimeout(() => {
    input.focus()
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  }, 0)
  return true
})()`)
const dialogShown = async (title) => {
  try { return String(ps(['-List'])).includes(title) } catch { return false }
}

try {
  const one = await launch(port, 'hinge-save')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1000)

  // 1. Box, hinge from the library, one-click mount on the rear edge.
  if (!(await clickCommand('primitiveBox'))) {
    await clickText('^Cietvielas$')
    await sleep(400)
    await clickText('^Kaste$')
  }
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'builder', 15000)
  await sleep(700)
  await clickText('^Izveidot detaļu$')
  await waitFor(async () => (await client.evaluate("!!document.querySelector('.tree-mesh-name')")), 'box created', 30000)
  await sleep(1200)

  await client.evaluate("(() => { const b = [...document.querySelectorAll('button')].find((el) => /bibliot|library/i.test(el.title || '')); b?.click(); return Boolean(b) })()")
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

  const mounted = await client.evaluate(`(() => {
    const row = document.querySelector('.hinge-mount-row')
    const hit = row && [...row.querySelectorAll('button')].find((b) => /Aizmugure/.test(b.innerText))
    if (!hit) return false
    hit.click()
    return true
  })()`)
  if (!mounted) throw new Error('no rear mount button')
  await sleep(2600)

  if (!(await deferredClick('[data-command="booleanUnion"]'))) throw new Error('no combine command')
  await waitFor(async () => JSON.parse(await state()).length === 1, 'bodies combined', 90000)
  await sleep(1500)
  const merged = JSON.parse(await state())[0]
  log('merged', JSON.stringify({ vertices: merged.vertices, size: merged.size, generator: merged.generator?.kind }))
  if (merged.generator?.kind !== 'hinge') throw new Error('the combined body lost its hinge parameters')

  // 2. Save the document through the real dialog.
  await modKey('s', 'KeyS')
  await sleep(1600)
  if (!(await dialogShown('Save SymCad document'))) throw new Error('no save dialog')
  fillDialog('Save SymCad document', docsDir)
  const savedPath = await waitFor(() => {
    const files = readdirSync(docsDir).filter((file) => file.toLowerCase().endsWith('.symcad'))
    return files.length ? join(docsDir, files[0]) : false
  }, 'document written', 25000)
  await sleep(1200)
  const saved = JSON.parse(readFileSync(savedPath, 'utf8'))
  const savedMesh = (saved.meshes ?? [])[0] ?? {}
  log('saved', JSON.stringify({ file: savedPath.split(/[\\/]/).pop(), meshes: saved.meshes?.length, generator: savedMesh.generator?.kind, assembly: Boolean(savedMesh.assembly) }))
  if (savedMesh.generator?.kind !== 'hinge') throw new Error('the saved document has no hinge generator')
  if (!savedMesh.assembly) throw new Error('the saved document has no hinge placement')

  // 3. Empty the scene, then open the saved document again.
  await modKey('n', 'KeyN')
  await waitFor(async () => JSON.parse(await state()).length === 0, 'scene cleared', 15000)
  await sleep(1200)

  await modKey('o', 'KeyO')
  await sleep(1400)
  if (!(await dialogShown('Open SymCad document'))) throw new Error('no open dialog')
  fillDialog('Open SymCad document', savedPath)
  await waitFor(async () => JSON.parse(await state()).length === 1, 'document reopened', 30000)
  await sleep(1800)
  const reopened = JSON.parse(await state())[0]
  log('reopened', JSON.stringify({ vertices: reopened.vertices, generator: reopened.generator?.kind, type: reopened.generator?.meta?.type }))
  if (reopened.generator?.kind !== 'hinge') throw new Error('the reopened body lost its hinge parameters')
  if (Math.abs(reopened.vertices - merged.vertices) > 0) log('note: reopened vertex count differs', reopened.vertices, merged.vertices)

  await clickCommand('fitView')
  await sleep(1500)
  await shot('0175-enge-atverta-parametriska.png')

  // 4. Still a live hinge: change the type, then the screw count.
  if (!(await deferredSelect('Tips', 'piano'))) throw new Error('no hinge type picker after reopening')
  await waitFor(async () => {
    const [entry] = JSON.parse(await state())
    return entry.generator?.meta?.type === 'piano' && entry.vertices !== reopened.vertices
  }, 'hinge type rebuilt', 90000)
  const piano = JSON.parse(await state())[0]
  log('piano after reopen', JSON.stringify({ vertices: piano.vertices, size: piano.size }))

  if (!(await deferredNumber('Skrūves uz atloku', 4))) throw new Error('no screw count field after reopening')
  await waitFor(async () => {
    const [entry] = JSON.parse(await state())
    return entry.generator?.params?.screws === 4 && entry.vertices !== piano.vertices
  }, 'screw count rebuilt', 90000)
  const four = JSON.parse(await state())[0]
  log('four screws after reopen', JSON.stringify({ vertices: four.vertices, size: four.size }))
  // The rebuilt joint must still span the box, not shrink to the hinge alone.
  if (four.size[0] < merged.size[0] * 0.9) throw new Error(`rebuilt body lost the box: ${JSON.stringify(four.size)} vs ${JSON.stringify(merged.size)}`)

  await clickCommand('fitView')
  await sleep(1500)
  await shot('0175-enge-atverta-klavieru-4-skruves.png')
  log('PASS')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  try { await shot('0175-enge-atverta-fail.png') } catch { /* ignore */ }
  process.exit(1)
}
