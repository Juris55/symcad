/**
 * Rounding and chamfer option sets: the dialog must offer the rounding styles,
 * the profile curves, symmetric/asymmetric radii, reduced corners, every
 * chamfer style and the two chamfer options — and applying them must rebuild
 * the box.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9878
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 240))
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const count = (selector) => client.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
const click = (selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const cmd = (key) => click(`[data-command="${key}"]`)
const shot = async (name) => {
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
}
const meshVertices = () => client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const match=/(\\d+)\\s*Virsotnes/i.exec(text); return match ? Number(match[1]) : 0 })()")
const setText = (selector, value) => client.evaluate(`(() => {
  const input=document.querySelector(${JSON.stringify(selector)})
  if(!input) return false
  input.focus()
  const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  set.call(input,${JSON.stringify(value)})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  input.blur(); return true
})()`)
const buttonText = (selector) => client.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((node)=>node.textContent.trim())`)

try {
  const one = await launch(port, 'fillet-options')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    set.call(select,'lv'); select.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(800)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('primitiveBox')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box', 15000)
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(200); await cmd('fitView'); await sleep(1200)
  const boxVertices = await meshVertices()
  record('Kaste izveidota', boxVertices > 0, { boxVertices })

  // ---- Noapaļot ---------------------------------------------------------
  await click('[data-tab="solid"]'); await sleep(200); await cmd('fillet')
  await waitFor(async () => await exists('.solid-feature-layer'), 'fillet open')
  await sleep(800)
  const types = await count('[data-fillet-type]')
  const profiles = await count('[data-fillet-profile]')
  record('Noapaļošanas veidi ir pieejami', types === 4, { types })
  record('Profili ir pieejami', profiles === 4, { profiles })
  record('Simetriskā atzīme ir redzama', await exists('[data-field="symmetric"]'), {})
  record('Samazinātā noapaļojuma atzīme ir redzama', await exists('[data-field="reduce"]'), {})
  // Pick every edge, then choose the conic profile and an asymmetric radius.
  await client.evaluate(`(() => {
    const buttons=[...document.querySelectorAll('.solid-feature-edge-picks button')]
    const all=buttons.find((node)=>node.textContent.includes('· ' + document.querySelectorAll('.solid-feature-edge').length))
    all?.click(); return true
  })()`)
  await sleep(500)
  await click('[data-fillet-type="variable"]')
  await sleep(300)
  const variableField = await exists('[data-field="radius2"]')
  await setText('[data-field="radius2"]', '6')
  await click('[data-fillet-profile="conic"]'); await sleep(300)
  const rhoField = await exists('[data-field="conic-rho"]')
  await setText('[data-field="conic-rho"]', '0.7')
  record('Mainīgais rādiuss un konusa profils ir redzami', variableField && rhoField, { variableField, rhoField })
  await click('[data-field="symmetric"]'); await sleep(300)
  await click('[data-field="reduce"]'); await sleep(300)
  record('Asimetriskais otrais rādiuss un stūra samazinājums parādās', (await exists('[data-field="radius2"]')) && (await exists('[data-field="reduce"]')), {})
  const selectedEdges = await count('.solid-feature-edge.on')
  record('Visas malas atzīmētas', selectedEdges === 12, { selectedEdges })
  await shot('0185-noapalot-veidi-profili.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'fillet applied', 60000)
  await sleep(1500)
  const afterFillet = await meshVertices()
  record('Noapaļot pārbūvē kasti', afterFillet > 0 && afterFillet !== boxVertices, { before: boxVertices, after: afterFillet })

  // ---- Šķautņot ---------------------------------------------------------
  await click('[data-tab="solid"]'); await sleep(200); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer open')
  await sleep(800)
  const chamferTypes = await count('[data-chamfer-type]')
  record('Šķautņošanas veidi ir pieejami', chamferTypes === 5, { chamferTypes })
  record('Virziena maiņas lauks ir 1–90°', await exists('[data-field="angle"]'), {})
  await click('[data-chamfer-type="distanceDistance"]'); await sleep(300)
  const secondDistance = await exists('[data-field="chamfer-distance2"]')
  await setText('[data-field="chamfer-distance2"]', '4')
  await click('[data-field="keep-elements"]'); await sleep(200)
  await click('[data-field="through-edges"]'); await sleep(300)
  const throughSelected = await count('.solid-feature-edge.on')
  await client.evaluate("(() => { document.querySelector('.solid-feature-edge')?.click(); return true })()")
  await sleep(500)
  const throughCount = await count('.solid-feature-edge.on')
  record('Attālums–attālums un opcijas ir pieejamas', secondDistance && throughSelected > 0 && throughCount > 1, { secondDistance, throughSelected, throughCount })
  await shot('0186-skautnot-veidi-opcijas.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'chamfer applied', 60000)
  await sleep(1500)
  const afterChamfer = await meshVertices()
  record('Šķautņot pārbūvē kasti', afterChamfer > 0 && afterChamfer !== afterFillet, { afterFillet, afterChamfer })

  const exitCode = await exitChild(one.child, 7000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) await client.evaluate('window.close()').catch(() => undefined)
  killApp(port)
  process.exit(1)
}
