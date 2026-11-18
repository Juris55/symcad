import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const port = Number(process.argv[2] ?? 9544)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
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
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const threadState = () => client.evaluate(`(() => {
  const layer = document.querySelector('.solid-feature-layer')
  const mesh = window.symcadDebugState?.()?.[0] ?? null
  return {
    open: Boolean(layer),
    rows: document.querySelectorAll('[data-thread-row]').length,
    marked: Number(layer?.getAttribute('data-thread-marked') ?? -1),
    rings: Number(layer?.getAttribute('data-thread-rings') ?? -1),
    threaded: (mesh?.holeFeature?.holes ?? []).filter((hole) => hole.threaded).length,
    holes: mesh?.holeFeature?.holes?.length ?? 0,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    remove: [...document.querySelectorAll('button')].some((b) => /noņemt operāciju|remove feature/i.test(b.innerText || '')),
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  }
})()`)
const createBoxWithHoles = async () => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1200)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('hole command', await clickCommand('^Caurums$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.solid-ring-grid .sf-btn')?.click()")
  await sleep(700)
  log('ring holes', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes applied', 180000)
  await sleep(2500)
}

try {
  const one = await launch(port, 'thread-flow')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  // The start screen may be the only thing open: click “Jauna detaļa” so a
  // document exists (Escape alone can leave the workspace without one).
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], .start-screen [role=link], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1800)
  await createBoxWithHoles()
  const holed = await threadState()
  log('holed', JSON.stringify(holed))

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('thread command', await clickCommand('^Vītne$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'thread dialog', 15000)
  await sleep(1200)
  const opened = await threadState()
  log('opened', JSON.stringify(opened))
  if (!opened.open || opened.rows !== 8 || opened.marked !== 0 || opened.rings !== 8) throw new Error('thread dialog did not show eight unmarked yellow circles')
  await shot('239-vitne-neatzimeta.png')

  // Click a hole in the 3D view: scan the top face until one mark appears.
  const canvas = await client.evaluate(`(() => {
    const el = document.querySelector('.viewport-canvas canvas') || document.querySelector('canvas')
    if (!el) return null
    const rect = el.getBoundingClientRect()
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
  })()`)
  const centerX = canvas.left + canvas.width / 2
  const centerY = canvas.top + canvas.height / 2
  let clicked = null
  for (const radius of [20, 45, 70, 95, 120, 150, 180]) {
    for (let step = 0; step < 12 && !clicked; step += 1) {
      const angle = (step / 12) * Math.PI * 2
      const x = centerX + Math.cos(angle) * radius
      const y = centerY + Math.sin(angle) * radius
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 })
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
      await sleep(180)
      const now = await threadState()
      if (now.marked > 0) clicked = { x: Math.round(x), y: Math.round(y), radius, step, marked: now.marked }
    }
    if (clicked) break
  }
  log('3d click', JSON.stringify(clicked))
  if (!clicked) throw new Error('clicking a hole in the 3D view did not mark it')

  // Mark two more holes that the 3D click did not already mark.
  await client.evaluate("(() => { const rows=[...document.querySelectorAll('[data-thread-row]')].filter((row) => !row.classList.contains('on')).slice(0,2); for (const row of rows) row.querySelector('.solid-hole-main')?.click(); return rows.length })()")
  await sleep(500)
  const marked = await threadState()
  log('marked', JSON.stringify(marked))
  await shot('240-vitne-atzimeta.png')
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'thread applied', 180000)
  await sleep(2500)
  const threaded = await threadState()
  log('threaded', JSON.stringify(threaded))
  if (threaded.threaded !== 3) throw new Error(`expected 3 threaded holes, got ${threaded.threaded}`)

  // Reopen: the three threaded holes must come back marked.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Vītne$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'thread dialog 2', 15000)
  await sleep(1000)
  const reopened = await threadState()
  log('reopened', JSON.stringify(reopened))
  if (reopened.marked !== 3) throw new Error(`reopened command lost the thread marks: ${reopened.marked}`)
  await shot('241-vitne-atverota.png')

  // Clear every mark: Apply must unthread all three, not be disabled.
  log('clear all', await clickButton('Noņemt atzīmes'))
  await sleep(500)
  const cleared = await threadState()
  log('cleared', JSON.stringify(cleared))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'threads removed', 180000)
  await sleep(2500)
  const plain = await threadState()
  log('unthreaded', JSON.stringify(plain))
  if (plain.threaded !== 0 || plain.holes !== 8) throw new Error(`unthread did not keep eight plain holes: ${JSON.stringify(plain)}`)

  // Hole dialog: the remove-feature button restores the box without holes.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog 3', 15000)
  await sleep(900)
  const holeDialog = await threadState()
  log('hole dialog', JSON.stringify(holeDialog))
  if (!holeDialog.remove) throw new Error('Hole dialog has no remove-feature button')
  await shot('242-caurumi-nonemti.png')
  log('remove holes', await clickButton('Noņemt operāciju'))
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes removed', 30000)
  await sleep(1800)
  const removed = await threadState()
  log('removed', JSON.stringify(removed))
  if (removed.holes !== 0 || removed.verts !== '24 Virsotnes') throw new Error(`remove holes did not restore the box: ${JSON.stringify(removed)}`)

  // The restored body must accept another feature again.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('fillet command', await clickCommand('^Noapaļot$'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(800)
  log('fillet all', await client.evaluate(`(() => {
    const re = /visas malas|all edges|alle kanten|все кромки|усі грані|visus kraštus|kõik servad|барлық жиек/i
    const button = [...document.querySelectorAll('.solid-feature-edge-picks button')].find((entry) => re.test(entry.innerText || ''))
    if (!button) return null
    button.click()
    return button.innerText.trim()
  })()`))
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'fillet applied', 180000)
  await sleep(2000)
  const filleted = await threadState()
  log('filleted', JSON.stringify(filleted))
  if (filleted.verts === '24 Virsotnes' || filleted.toasts.some((toast) => /neizdev|failed|kļūd/i.test(toast))) {
    throw new Error(`another feature failed on the restored body: ${JSON.stringify(filleted)}`)
  }

  log('PASS', JSON.stringify({ opened, threaded, reopened, cleared, unthreaded: plain, removed, filleted: filleted.verts }))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-700)')) } catch { /* ignore */ }
  process.exit(1)
}
