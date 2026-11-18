import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Marking must stay instant: eight holes marked one by one (seat circle off +
 * rim picked) may not rebuild the part after every click. Built geometry is
 * counted in window.__symcadBuilds; Apply is timed separately.
 */
const port = Number(process.argv[2] ?? 9445)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-mark-perf.symcad')
copyFileSync(source, local)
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

try {
  const one = await launch(port, 'disc-mark-perf')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(6000)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)

  const baseline = await client.evaluate('window.__symcadBuilds ?? 0')
  const marks = []
  const started = Date.now()
  for (let index = 0; index < 8; index += 1) {
    const mark = await client.evaluate(`(() => {
      // Marking is a selection change (the yellow edge pick), like a 3D click.
      const rows = [...document.querySelectorAll('.solid-feature-edge')].filter((el) => {
        const text = (el.innerText || '').replace(/\\s+/g, ' ')
        return /Ø8\./.test(text) && /augšpuse/i.test(text)
      })
      const row = rows[${index}]
      row?.click()
      return { rows: rows.length, row: Boolean(row) }
    })()`)
    marks.push(mark)
  }
  const markingMs = Date.now() - started
  await sleep(900)
  const afterMarking = await client.evaluate(`(() => ({
    builds: window.__symcadBuilds ?? 0,
    off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
    on: document.querySelectorAll('.solid-feature-edge.on').length,
  }))()`)
  log('marking', JSON.stringify({ markingMs, baseline, afterMarking, marks: marks.filter(Boolean).length }))
  if (!marks.every(Boolean)) throw new Error('not all eight holes were found in the rows')
  if (afterMarking.builds !== baseline) throw new Error(`marking rebuilt the part ${afterMarking.builds - baseline} time(s)`)
  if (afterMarking.on < 10) throw new Error(`expected 10 picked edges, got ${afterMarking.on}`)

  const applyStart = Date.now()
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 240000)
  const applyMs = Date.now() - applyStart
  await sleep(4000)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    builds: window.__symcadBuilds ?? 0,
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('apply', JSON.stringify({ applyMs, after }))
  if (after.edgeDebug.includes('csg')) throw new Error(`fell back to CSG: ${JSON.stringify(after.edgeDebug)}`)
  const stored = after.state?.[0]?.edgeFeature
  if (!stored) throw new Error('no edge feature after apply')
  if (applyMs > 30000) throw new Error(`apply took ${applyMs} ms`)

  await clickCommand('ietilpin|fit')
  await sleep(2600)
  await shot('160-8-caurumi-ar-malam.png')
  log('PASS', `marking ${markingMs} ms with 0 builds; apply ${applyMs} ms; edges=${stored.edges}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
