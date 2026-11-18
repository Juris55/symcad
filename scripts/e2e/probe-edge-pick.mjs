// Does clicking an edge in the 3D view actually select it?
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)

try {
  const one = await launch(9856, 'edge-pick')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()")
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)
  await click('[data-tab="solid"]'); await sleep(250)
  await cmd('primitiveBox')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(350)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box')
  await sleep(1000)
  await click('[data-tab="tools"]'); await sleep(200); await cmd('fitView'); await sleep(1200)
  await click('[data-tab="solid"]'); await sleep(200); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer')
  await sleep(800)
  const rect = await client.evaluate("(() => { const el=document.querySelector('.viewport'); const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()")
  log('viewport', JSON.stringify(rect))
  log('edge rows', await client.evaluate("document.querySelectorAll('.solid-feature-edge').length"))
  const selectedCount = () => client.evaluate("document.querySelectorAll('.solid-feature-edge-row.on, .solid-feature-edge.on').length")
  let found = null
  const targets = []
  for (let fx = 0.2; fx <= 0.8; fx += 0.03) targets.push([fx, 0.62], [fx, 0.38], [fx, 0.5])
  for (const [fx, fy] of targets) {
    const x = rect.x + rect.w * fx
    const y = rect.y + rect.h * fy
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
    await sleep(120)
    const count = await selectedCount()
    if (count > 0) { found = { fx, fy, count }; break }
  }
  log('pick result', JSON.stringify(found))
  const header = await client.evaluate("(() => [...document.querySelectorAll('.solid-feature-edges-head, .solid-feature-edge-count, .solid-feature-edges-count')].map((e)=>e.innerText).join(' | '))()")
  log('header', header)
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9856)
  process.exit(1)
}
