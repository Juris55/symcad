import { copyFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Opens the torn build-14 save and reports exactly what the heal produced:
 * the per-edge sides (the user chose INNER on the outline) and the vertex
 * count. No Apply is pressed.
 */
const port = Number(process.argv[2] ?? 9437)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const source = process.argv[3] ?? 'C:/Users/daimo/Downloads/Jauna detaļa.symcad'
const local = join(root, '.tmp', 'e2e', 'disc-inner-open.symcad')
copyFileSync(source, local)
let client

try {
  const one = await launch(port, 'disc-inner-open')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate(`(() => { window.symcadDebugOpen(${JSON.stringify(local)}); return true })()`)
  await sleep(4000)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(7000)
  const state = await client.evaluate(`(() => ({
    verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
    edgeDebug: (window.__edgeDebugLog ?? []).map((entry) => entry?.path),
    state: window.symcadDebugState?.() ?? null,
  }))()`)
  log('state', JSON.stringify(state))
  const sides = state.state?.[0]?.edgeFeature?.sides ?? {}
  const inner = Object.values(sides).filter((side) => side === 'inner').length
  log('sides', JSON.stringify({ entries: Object.keys(sides).length, inner }))
  if (inner !== 2) throw new Error(`expected 2 inner sides on the outline, got ${inner}`)
  writeFileSync(join(shotsDir, '156-ieksejais-atverts.png'), Buffer.from((await client.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
  // Side view: a groove shows as a notch at both outline corners, a roundover as
  // a bulge. Zoom in so the profile is readable.
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.su-commandbar-button')].find((b) => /priekš/i.test((b.innerText || '').trim()))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(2600)
  for (let index = 0; index < 3; index += 1) {
    await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('.viewport-toolbar button')].find((b) => /tuvin|zoom in/i.test(b.getAttribute('title') || ''))
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(700)
  }
  await sleep(900)
  writeFileSync(join(shotsDir, '157-ieksejais-sans.png'), Buffer.from((await client.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'))
  log('PASS', `heal kept the inner sides (${state.verts})`)
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
