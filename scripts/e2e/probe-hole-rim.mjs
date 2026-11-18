import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Per-hole rim treatment: switch the seat circle OFF for one hole, pick that
 * hole's top rim in the edge list, give it its own radius and round it. The
 * other seven keep their counterbore seats; the outline keeps its groove.
 */
const port = Number(process.argv[2] ?? 9439)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-hole-rim.symcad')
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
  const one = await launch(port, 'disc-hole-rim')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(7000)
  const healed = await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null")
  log('healed', healed)

  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)

  // Switch the first top seat OFF and remember its hole coordinates.
  const target = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.solid-hole-rim-card')].find((c) => /top$/.test(c.dataset.hole || ''))
    if (!card) return null
    const hole = card.dataset.hole
    card.querySelector('.solid-hole-rim-toggle')?.click()
    const match = /^mouth-(-?\\d+):(-?\\d+)/.exec(hole || '')
    const label = card.querySelector('.solid-hole-rim-name')?.innerText ?? ''
    return { hole, label, x: match ? Number(match[1]) / 1e3 : null, z: match ? Number(match[2]) / 1e3 : null }
  })()`)
  log('seat off', JSON.stringify(target))
  if (!target?.label) throw new Error('no top seat row found')
  await sleep(900)

  // Add this hole's top rim to the restored outline picks (the user picks it on
  // top of the part's rounding, they do not clear the outline first).
  const picked = await client.evaluate(`(() => {
    const label = ${JSON.stringify(target.label)}
    const coords = (label.match(/\\(([^)]+)\\)/) || [])[1] || label
    const row = [...document.querySelectorAll('.solid-feature-edge')].find((el) => {
      const text = (el.innerText || '').replace(/\\s+/g, ' ')
      return text.includes('(' + coords + ')') && /augšpuse/i.test(text)
    })
    if (!row) return { hit: false, rows: [...document.querySelectorAll('.solid-feature-edge')].map((el) => (el.innerText || '').replace(/\\s+/g, ' ')).slice(0, 6) }
    row.click()
    return { hit: true, text: (row.innerText || '').replace(/\\s+/g, ' ') }
  })()`)
  log('picked rim', JSON.stringify(picked))
  if (!picked.hit) throw new Error('hole rim row not found')
  log('selected rows', JSON.stringify(await client.evaluate("document.querySelectorAll('.solid-feature-edge.on').length")))

  // Its own radius and side from the per-edge row ("IZMĒRS KATRAI MALAI"):
  // radius 1 mm and INNER, which must groove just this hole's rim.
  const row = await client.evaluate(`(() => {
    const label = ${JSON.stringify(target.label)}
    const coords = (label.match(/\\(([^)]+)\\)/) || [])[1] || label
    const entry = [...document.querySelectorAll('.solid-feature-edge-row')].find((el) => (el.innerText || '').includes('(' + coords + ')'))
    if (!entry) return { hit: false }
    const input = entry.querySelector('input')
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(input, '1')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.blur()
    }
    const toggle = entry.querySelector('.solid-side-toggle')
    toggle?.click()
    return { hit: true, value: input?.value ?? null, side: toggle?.className ?? null }
  })()`)
  log('per-edge row', JSON.stringify(row))
  if (!row.hit) throw new Error('per-edge size row not found')
  await sleep(1200)

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4500)
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('after apply', JSON.stringify(after))
  if (after.edgeDebug.includes('csg')) throw new Error(`fell back to CSG: ${JSON.stringify(after.edgeDebug)}`)
  const afterVerts = after.state?.[0]?.vertices ?? 0
  const healedVerts = Number((healed || '').replace(/[^\d]/g, ''))
  if (!afterVerts) throw new Error('mesh missing after apply')
  const storedEdges = after.state?.[0]?.edgeFeature?.edges ?? 0
  // 2 outline loops + the picked hole rim: the per-hole treatment must persist.
  if (storedEdges !== 3) throw new Error(`the picked hole rim was not saved (edges=${storedEdges})`)
  if (storedEdges === 3 && afterVerts === healedVerts) throw new Error('the picked rim produced no geometry change')

  await clickCommand('ietilpin|fit')
  await sleep(2600)
  for (let index = 0; index < 2; index += 1) {
    await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(700)
  }
  await shot('158-viens-caurums-noapalots.png')
  log('PASS', `rim treated: ${healedVerts} -> ${afterVerts} vertices, hole ${target.label}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
