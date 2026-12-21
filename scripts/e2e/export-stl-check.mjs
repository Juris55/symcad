import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, fillDialog, log, hasDialog, root, outDir, scriptDir } from './lib.mjs'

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
  const one = await launch(port, 'export-stl')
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

  const openThreadTab = await client.evaluate("(() => { const tabs=[...document.querySelectorAll('.solid-tabs [role=tab]')]; const hit=tabs.find((t)=>/Vītne|Thread/i.test(t.innerText)); hit?.click(); return Boolean(hit) })()")
  log('thread tab open', openThreadTab)
  await sleep(400)
  const threaded = await client.evaluate(`(() => {
    window.__symcadErrors = window.__symcadErrors || []
    window.addEventListener('error', (event) => window.__symcadErrors.push('error: ' + (event.message || event.error)))
    window.addEventListener('unhandledrejection', (event) => window.__symcadErrors.push('rejection: ' + String(event.reason)))
    const original = console.error
    console.error = (...args) => { window.__symcadErrors.push('console: ' + args.map((a) => (a && a.stack) || String(a)).join(' ')); original(...args) }
    const label = [...document.querySelectorAll('.solid-feature-check')].find((el) => /vītni|thread/i.test(el.innerText || ''))
    const box = label?.querySelector('input[type=checkbox]')
    if (!box) return { ok: false }
    if (!box.checked) box.click()
    return { ok: true, checked: box.checked }
  })()`)
  log('thread checkbox', JSON.stringify(threaded))
  await sleep(500)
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
  record('Urbumi izgriezti ar vītni', afterVerts > 10000 && threaded.ok, { beforeVerts, afterVerts, toast, state })

  // STL export of the threaded plate: the user could not save it anywhere.
  const exportsDir = join(outDir, 'data-export-stl', 'exports')
  const listStl = (dir) => {
    try { return readdirSync(dir).filter((name) => name.toLowerCase().endsWith('.stl')).map((name) => join(dir, name)) } catch { return [] }
  }
  const clearStl = (dir) => { for (const file of listStl(dir)) rmSync(file, { force: true }) }
  /** Export to a folder (the export command now asks for a folder, not a file). */
  const exportTo = async (folderPath) => {
    const startedAt = Date.now()
    const clicked = await clickCommand('Eksportēt STL')
    log('export click', JSON.stringify(clicked).slice(0, 260))
    await sleep(400)
    // The STL command first asks which face rests on the printer bed; keep the default.
    const planeDialog = await client.evaluate("Boolean(document.querySelector('.export-plane-modal'))")
    if (planeDialog) {
      await client.evaluate("document.querySelector('[data-export-plane-go]')?.click()")
      log('export plane confirmed', planeDialog)
    }
    const dialogOpen = await waitFor(async () => hasDialog('Export STL'), 'export folder dialog', 12000).catch(() => false)
    if (dialogOpen) {
      fillDialog('Export STL', folderPath)
    }
    const deliveredPath = await waitFor(() => {
      const inFolder = listStl(folderPath).filter((file) => statSync(file).mtimeMs >= startedAt - 2000)
      if (inFolder.length) return inFolder[0]
      const delivered = listStl(exportsDir).filter((file) => statSync(file).mtimeMs >= startedAt - 2000)
      return delivered.length ? delivered[0] : false
    }, 'stl delivered', 30000).catch(() => false)
    const toastText = await client.evaluate("[...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-1)[0] ?? ''")
    return { deliveredPath, chosen: typeof deliveredPath === 'string' && deliveredPath.startsWith(folderPath), toastText }
  }

  try {
    const saveFolder = outDir
    clearStl(saveFolder)
    clearStl(exportsDir)
    await clickCommand('Tīkls')
    await sleep(400)
    const first = await exportTo(saveFolder)
    const firstBytes = first.deliveredPath ? statSync(first.deliveredPath).size : 0
    record('Vītņotā detaļa eksportēta uz STL', firstBytes > 50000 && Boolean(first.deliveredPath), { bytes: firstBytes, deliveredPath: first.deliveredPath, chosen: first.chosen, toastText: first.toastText.slice(0, 200) })
    log('export toast', JSON.stringify(first.toastText))
    const remembered = await client.evaluate('window.symcad.getDefaultFolder()')
    const normalize = (value) => String(value ?? '').replace(/[\\/]+$/, '').toLowerCase()
    record('Pēdējā eksporta mape tiek atcerēta visiem logiem', normalize(remembered) === normalize(saveFolder), { remembered, saveFolder })
  } catch (error) {
    record('Vītņotā detaļa eksportēta uz STL', false, String(error).slice(0, 200))
  }

  // Downloads is where the user's saves failed with "no administrator rights"
  // when electron.exe carried a Low integrity label. It must now accept the STL
  // directly; a machine that still blocks it must still get the guaranteed copy.
  try {
    const blockedFolder = join(homedir(), 'Downloads', 'SymCad E2E')
    mkdirSync(blockedFolder, { recursive: true })
    clearStl(blockedFolder)
    clearStl(exportsDir)
    const second = await exportTo(blockedFolder)
    const bytes = second.deliveredPath ? statSync(second.deliveredPath).size : 0
    const explained = /neļāva|atvēru|pārvelc|Ransomware/i.test(second.toastText)
    record(
      'STL saglabājas arī aizsargātā mapē (vai drošā rezervē ar paskaidrojumu)',
      bytes > 50000 && Boolean(second.deliveredPath) && (second.chosen || explained),
      { blockedFolder, deliveredPath: second.deliveredPath, bytes, chosen: second.chosen, toastText: second.toastText.slice(0, 240) },
    )
    if (second.chosen) clearStl(blockedFolder)
    rmSync(blockedFolder, { recursive: true, force: true })
  } catch (error) {
    record('STL saglabājas arī aizsargātā mapē', false, String(error).slice(0, 200))
  }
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
