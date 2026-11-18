import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The user's whole workflow on the unmodified build-13 save:
 *   open (auto-heal) -> Cietvielas › Noapaļot -> seat on, flat counterbore,
 *   both faces -> switch two hole seats off with the yellow circles -> Apply.
 * Then the dialog is reopened to prove the per-hole on/off state persisted.
 */
const port = Number(process.argv[2] ?? 9424)
// '^Noapaļot$' (fillet) or '^Šķautņot$' (chamfer) — both must rebuild the
// outline directly and cut the seats the same way.
const command = process.argv[3] ?? '^Noapaļot$'
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[4] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
/** First screenshot number, so the fillet and chamfer runs keep both sets. */
const shotBase = Number(process.argv[5] ?? 148)
const local = join(root, '.tmp', 'e2e', 'disc-part-seat.symcad')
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
const clickButton = (pattern, root = 'body') => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll(${JSON.stringify(root + ' button')})].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'disc-seat')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(3500)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(5000)
  const opened = await client.evaluate(`(() => ({
    version: document.querySelector('.brand-version')?.innerText ?? null,
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
  }))()`)
  log('opened', JSON.stringify(opened))
  if (!(opened.edgeDebug || []).includes('rims-only')) throw new Error(`heal did not run cleanly: ${JSON.stringify(opened.edgeDebug)}`)

  // Open the fillet command for the selected solid.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  const filletOpen = await clickCommand(command)
  log('fillet command', filletOpen)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'fillet dialog', 15000)
  await sleep(1500)

  // Seat on.
  const seatOn = await client.evaluate(`(() => {
    const box = [...document.querySelectorAll('.solid-feature-check')].find((el) => /cauruma malu|hole rim/i.test(el.innerText || ''))
    const input = box?.querySelector('input[type=checkbox]')
    if (input && !input.checked) input.click()
    return input ? input.checked : null
  })()`)
  log('seat checkbox', seatOn)
  await sleep(900)
  // Flat counterbore (cilindrisks) and both faces.
  log('type bore', await clickButton('Cilindrisks iegremdējums'))
  await sleep(600)
  log('side both', await clickButton('Abas puses'))
  await sleep(1200)
  const rows = await client.evaluate(`(() => ({
    count: document.querySelectorAll('.solid-hole-rim-card').length,
    on: document.querySelectorAll('.solid-hole-rim-card[data-seat=on]').length,
    groups: [...document.querySelectorAll('.solid-hole-rim-group-head')].map((e) => e.innerText.trim()),
    type: [...document.querySelectorAll('.solid-hole-rim-choice button.on')].map((b) => b.innerText.trim()),
    radius: document.querySelector('.solid-hole-rim-radius input')?.value ?? null,
    depth: document.querySelector('.solid-hole-rim-depth input')?.value ?? null,
  }))()`)
  log('rows', JSON.stringify(rows))
  if (rows.count < 16) throw new Error(`expected 16 seat rows (8 per face), got ${rows.count}`)

  // Switch two top-face seats off: yellow circle = seat cut, grey = plain hole.
  const toggled = await client.evaluate(`(() => {
    const cards = [...document.querySelectorAll('.solid-hole-rim-card')]
    const off = cards.slice(0, 2).map((card) => {
      card.querySelector('.solid-hole-rim-toggle')?.click()
      return card.dataset.hole
    })
    return { off, total: cards.length }
  })()`)
  log('toggle clicks', JSON.stringify(toggled))
  await sleep(900)
  let seatsOff = await client.evaluate("document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length")
  // A click can land while the debounced preview rebuild re-renders the rows;
  // retry the missing toggles instead of applying without them.
  for (let attempt = 0; attempt < 3 && seatsOff < 2; attempt += 1) {
    await client.evaluate(`(() => {
      const cards = [...document.querySelectorAll('.solid-hole-rim-card[data-seat=on]')]
      cards.slice(0, 2 - ${seatsOff}).forEach((card) => card.querySelector('.solid-hole-rim-toggle')?.click())
      return true
    })()`)
    await sleep(800)
    seatsOff = await client.evaluate("document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length")
  }
  log('seats off after toggles', seatsOff)
  if (seatsOff < 2) throw new Error(`per-hole toggles did not register (off=${seatsOff})`)

  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'applied', 180000)
  await sleep(4000)
  log('debug state after apply', JSON.stringify(await client.evaluate('window.symcadDebugState?.() ?? null')))
  const after = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
  }))()`)
  log('after apply', JSON.stringify(after))
  const appliedPaths = after.edgeDebug || []
  if (appliedPaths.includes('csg')) throw new Error(`outline fell back to CSG: ${JSON.stringify(appliedPaths)}`)
  if (!appliedPaths.includes('rims-only')) throw new Error(`outline was not rebuilt directly: ${JSON.stringify(appliedPaths)}`)

  // Reopen: the per-hole seat state must come back from the document.
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand(command)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'reopened dialog', 15000)
  await sleep(1500)
  const reopened = await client.evaluate(`(() => ({
    count: document.querySelectorAll('.solid-hole-rim-card').length,
    on: document.querySelectorAll('.solid-hole-rim-card[data-seat=on]').length,
    off: document.querySelectorAll('.solid-hole-rim-card[data-seat=off]').length,
    sides: [...document.querySelectorAll('.solid-hole-rim-choice button.on')].map((b) => b.innerText.trim()),
  }))()`)
  log('reopened', JSON.stringify(reopened))
  log('apply log', JSON.stringify(await client.evaluate('window.__applyLog ?? null')))
  log('debug state reopened', JSON.stringify(await client.evaluate('window.symcadDebugState?.() ?? null')))
  // The footer's first non-accent button is the red "Remove feature"; close
  // with the Cancel button by its exact label so no other sf-btn is hit.
  const cancel = await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.solid-feature-layer button')].find((b) => /^(atcelt|cancel)$/i.test((b.innerText || '').trim()))
    if (!hit) return false
    hit.click()
    return true
  })()`)
  log('cancel', cancel)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'dialog closed', 15000)

  await clickCommand('ietilpin|fit')
  await sleep(1400)
  // Close-up: use the app's own zoom buttons, so the seat walls, the floor and
  // the outline are readable instead of a thumbnail of the whole disc.
  const zoom = async (clicks) => {
    for (let index = 0; index < clicks; index += 1) {
      const hit = await client.evaluate(`(() => {
        const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
        if (!button) return false
        button.click()
        return true
      })()`)
      if (!hit) throw new Error('zoom-in button not found')
      await sleep(250)
    }
  }
  // Oblique top close-up: the same angle as the user's "Detaļas augša" shots.
  const noDialog = async (label) => {
    if (await client.evaluate("!!document.querySelector('.solid-feature-layer')")) {
      throw new Error(`dialog still open before ${label}`)
    }
  }
  await clickCommand('izometrija|isometric')
  // The isometric camera keeps settling for several seconds; zooming earlier is
  // undone by that motion, so wait it out and zoom slowly.
  await sleep(5200)
  for (let index = 0; index < 3; index += 1) {
    await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(700)
  }
  await sleep(900)
  await noDialog('top shot')
  await shot(`${shotBase}-iegremdejumi-augsa.png`)
  await clickCommand('apakš')
  await sleep(3000)
  await zoom(2)
  await sleep(800)
  await noDialog('bottom shot')
  await shot(`${shotBase + 1}-iegremdejumi-apaksa.png`)
  await clickCommand('izometrija|isometric')
  await sleep(1600)
  await noDialog('iso shot')
  await shot(`${shotBase + 2}-iegremdejumi-izometrija.png`)

  if (reopened.count < 16) throw new Error(`reopened dialog lost the seat rows: ${JSON.stringify(reopened)}`)
  if (reopened.off < 2) throw new Error(`per-hole seat state was not persisted: ${JSON.stringify(reopened)}`)
  log('PASS', `healed ${opened.verts} -> seated ${after.verts}; rows ${rows.count}, off ${reopened.off}`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ }
  process.exit(1)
}
