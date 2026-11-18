import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9389)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(note ?? null).slice(0, 300)}`)
}
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}
const clickCommand = (text) => client.evaluate(`(() => {
  const buttons = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')]
  const hit = buttons.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, labels: buttons.map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 40) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 20) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button, [role=button]')].find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: hit.getAttribute('title') || hit.getAttribute('aria-label') }
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const verts = async () => {
  // Saved sketches and meshes share the row class; select the last solid row.
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(300)
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.sketch-canvas svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}

try {
  const one = await launch(port, 'thread-existing')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  // Sketch: one rectangle and four circles.
  await clickCommand('Dizains')
  await sleep(300)
  await clickCommand('Taisnstūris')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.sketch-canvas')"), 'sketch pad')
  await sleep(500)
  await canvasClick(0.34, 0.34)
  await canvasClick(0.66, 0.66)

  await clickCommand('Aplis')
  await sleep(300)
  for (const [cx, cy] of [[0.42, 0.42], [0.58, 0.42], [0.42, 0.58], [0.58, 0.58]]) {
    await clickCommand('Aplis')
    await sleep(250)
    await canvasClick(cx, cy)
    await canvasClick(cx + 0.025, cy)
  }
  const entities = await client.evaluate("(() => document.querySelector('.sketch-foot')?.innerText ?? '')()")
  record('Skicē uzzīmēts taisnstūris un 4 apļi', /Elementi:\s*5|Entities:\s*5/.test(entities), entities.slice(0, 120))
  await shot('27-skice-ar-urbumiem.png')

  const finish = await clickTitle('^Aizvērt skici$')
  log('close sketch', JSON.stringify(finish))
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.sketch-canvas')")), 'sketch closed')
  await sleep(700)
  log('after close', JSON.stringify(await client.evaluate("(() => ({ pad: !!document.querySelector('.sketch-canvas'), tab: [...document.querySelectorAll('.workspace-tab')].find((t) => t.classList.contains('selected'))?.innerText, meshes: document.querySelector('.su-commandbar-note')?.innerText ?? '0' }))()")))

  // Solid: create a plate that will receive the sketch holes.
  await clickCommand('Cietvielas')
  await sleep(500)
  log('after tab', JSON.stringify(await client.evaluate("(() => ({ pad: !!document.querySelector('.sketch-canvas'), tab: [...document.querySelectorAll('.workspace-tab')].find((t) => t.classList.contains('selected'))?.innerText }))()")))
  await clickCommand('Kaste')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
  await sleep(300)
  await clickText('.part-builder-modal button', 'izveidot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box closed')
  await sleep(1200)
  const boxCount = await meshCount()
  record('Kaste izveidota', boxCount === 1, { boxCount })
  log('after box', JSON.stringify(await client.evaluate("(() => ({ pad: !!document.querySelector('.sketch-canvas'), tab: [...document.querySelectorAll('.workspace-tab')].find((t) => t.classList.contains('selected'))?.innerText, toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1) }))()")))

  // Saved sketches share the .tree-mesh class and come first, so pick the last
  // row: the imported/generated solids sit below the SKICES section.
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  const beforeVerts = await verts()

  const holeClick = await clickCommand('Caurums')
  log('hole click', JSON.stringify(holeClick))
  await sleep(800)
  log('hole toast', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 8000)
  await sleep(500)
  const addCenters = await clickText('.solid-feature-layer .sf-btn', 'skices caurumus')
  log('add sketch centers', JSON.stringify(addCenters))
  await sleep(500)
  const centersState = await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-feature-hole-positions .solid-feature-edge-row').length,
    labels: [...document.querySelectorAll('.solid-feature-hole-label')].map((e) => e.innerText.trim()).slice(0, 6),
  }))()`)
  record('Caurumu pozīcijas no skices', (centersState.rows ?? 0) >= 4, centersState)

  await clickText('.sf-btn.accent', '')
  await sleep(3200)
  const afterVerts = await verts()
  const lastHoles = await client.evaluate('window.__symcadLastHoles ?? null')
  log('lastHoles', JSON.stringify(lastHoles))
  const foundLabel = await client.evaluate('window.__foundThreadLabel ?? null')
  log('threadLabelFound', JSON.stringify(foundLabel))
  const toast = await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")
  const state = await client.evaluate("(() => ({ meshes: document.querySelector('.su-commandbar-note')?.innerText ?? '0', names: [...document.querySelectorAll('.tree-mesh .tree-mesh-name')].map((e) => e.innerText.trim()), body: document.body.innerText.length, errors: (window.__symcadErrors ?? []).slice(-5) }))()")
  log('after apply', JSON.stringify(state))
  record('Urbumi izgriezti', afterVerts > 5000, { beforeVerts, afterVerts, toast, state })

  const plainVerts = afterVerts
  const threadClick = await clickCommand('Vītne')
  log('thread click', JSON.stringify(threadClick).slice(0, 200))
  await sleep(1500)
  log('after thread click', JSON.stringify(await client.evaluate("(() => ({ toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-3), builders: !!document.querySelector('.part-builder-modal'), docks: [...document.querySelectorAll('.solid-feature-dock, .settings-modal')].map((e) => e.className) }))()")))
  const dialog = await client.evaluate("(() => ({ open: !!document.querySelector('.solid-feature-dock'), rows: document.querySelectorAll('.solid-hole-row').length, text: document.querySelector('.solid-feature-dock')?.innerText.slice(0, 200) }))()")
  log('thread dialog', JSON.stringify(dialog))
  record('Vītnes dialogs atrod gatavos caurumus', Boolean(dialog.open) && dialog.rows >= 4, `${dialog.rows} rindas`)
  const stylePick = await client.evaluate("(() => { const b = [...document.querySelectorAll('.solid-feature-dock .solid-feature-segment button')].find((x) => /Konusiegremd/i.test(x.innerText)); b?.click(); return b?.innerText ?? null })()")
  log('style pick', JSON.stringify(stylePick))
  await sleep(400)
  const clicked = await client.evaluate("(() => { const b = document.querySelector('.solid-feature-dock .sf-btn.accent'); b?.click(); return { ok: Boolean(b), disabled: b?.disabled ?? null, label: b?.innerText?.trim() } })()")
  log('apply click', JSON.stringify(clicked))
  await sleep(700)
  log('right after apply', JSON.stringify(await client.evaluate("(() => ({ toast: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2), dock: !!document.querySelector('.solid-feature-dock'), errors: (window.__symcadErrors ?? []).slice(-3) }))()")))
  await sleep(4000)
  const threadedVerts = await verts()
  const toastAfter = await client.evaluate("[...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? ''")
  log('thread apply', JSON.stringify({ plainVerts, threadedVerts, toastAfter }))
  record('Vītne iegriezta gatavajos caurumos', (threadedVerts ?? 0) > (plainVerts ?? 0) * 3, `${plainVerts} -> ${threadedVerts}`)
  await clickTitle('izometrisk|isometric')
  await sleep(1200)
  await clickTitle('ietilpin|fit')
  await sleep(2500)
  await shot('28-plaksne-ar-skices-urbumiem.png')

  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await sleep(900)
  const undone = await verts()
  record('Urbumu operāciju var atcelt', undone === beforeVerts, { undone, beforeVerts })

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-sketch-holes-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
