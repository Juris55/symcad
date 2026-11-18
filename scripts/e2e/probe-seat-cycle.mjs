import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Full cycle the user performs:
 *   switch a hole's seat OFF → Apply → reopen the command → switch it ON again.
 * Logs the dialog store at every step (window.symcadDebugState().dialog) so the
 * difference between "row shows yellow" and "geometry gets the seat" is visible.
 */
const port = Number(process.argv[2] ?? 9456)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-cycle.symcad')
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
const state = () => client.evaluate(`(() => {
  const value = window.symcadDebugState?.() ?? null
  return {
    mesh: value?.[0] ? { verts: value[0].vertices, rimOff: value[0].edgeFeature?.rimOff ?? null, edges: value[0].edgeFeature?.edges ?? null } : null,
    dialog: value?.dialog ?? null,
    rows: {
      off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
      on: document.querySelectorAll('.solid-hole-rim-card[data-seat=on]').length,
    },
  }
})()`)
const openDialog = async () => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  await clickCommand('^Noapaļot$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(1500)
}
const apply = async () => {
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(3500)
}

try {
  const one = await launch(port, 'disc-cycle')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(6000)

  await openDialog()
  log('opened', JSON.stringify(await state()))

  // 1) Switch one hole's seat off (the first top row).
  const hole = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.solid-hole-rim-card')].find((c) => /top$/.test(c.dataset.hole || ''))
    card?.querySelector('.solid-hole-rim-toggle')?.click()
    return card?.dataset.hole ?? null
  })()`)
  await sleep(1500)
  log('after off', JSON.stringify({ hole, ...(await state()) }))
  await apply()
  log('after apply 1', JSON.stringify(await state()))

  // 2) Reopen and switch it back on.
  await openDialog()
  log('reopened', JSON.stringify(await state()))
  const rowState = await client.evaluate(`(() => {
    const card = [...document.querySelectorAll('.solid-hole-rim-card[data-seat=off]')][0]
    return card ? card.dataset.hole : 'none'
  })()`)
  log('row seat before on', rowState)
  await client.evaluate(`(() => {
    // Click the row the user sees as grey, not an id from the previous session:
    // a re-detection can key the same mouth under a slightly different id.
    const card = [...document.querySelectorAll('.solid-hole-rim-card[data-seat=off]')][0]
    card?.querySelector('.solid-hole-rim-toggle')?.click()
    return Boolean(card)
  })()`)
  await sleep(1800)
  log('after on', JSON.stringify(await state()))
  await shot('164-cikls-ieslegts.png')
  await apply()
  const final = await state()
  log('after apply 2', JSON.stringify(final))
  const off = Object.entries(final.mesh?.rimOff ?? {}).filter(([, value]) => value)
  if (off.length !== 0) throw new Error(`seat stayed off after the cycle: ${JSON.stringify(final.mesh?.rimOff)}`)
  log('PASS', `cycle completed; verts=${final.mesh?.verts}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-500)')) } catch { /* ignore */ }
  process.exit(1)
}
