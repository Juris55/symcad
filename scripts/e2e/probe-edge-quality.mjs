import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const shot = async (name) => {
  await sleep(500)
  const r = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}`, Buffer.from(r.data, 'base64'))
}
const viewportClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.viewport'); const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(700)
}

try {
  const one = await launch(9869, 'edge-quality')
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
  await click('[data-tab="solid"]'); await sleep(250); await cmd('cylinder')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
    const values=['100','20']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); input.blur() })
    return inputs.map((i)=>i.value)
  })()`)
  await sleep(1500)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('chamfer')
  await waitFor(async () => await exists('.solid-feature-layer'), 'chamfer')
  await sleep(700)
  // Explicitly pick the longest (rim) edge from the list.
  await client.evaluate("(() => { const b=document.querySelector('.solid-feature-edge'); b?.click(); return Boolean(b) })()")
  await sleep(600)
  await client.evaluate(`(() => {
    const input=document.querySelector('[data-field="size"]')
    if(!input) return false
    input.focus()
    const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    set.call(input,'4')
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.blur(); return true
  })()`)
  await sleep(900)
  await shot('100-chamfer-preview.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'chamfer applied', 25000)
  await sleep(1500)
  await shot('101-chamfer-applied.png')

  // Add a bolt circle, then look at the chamfered rim again.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole')
  await sleep(700)
  await viewportClick(0.5, 0.44)
  await sleep(400)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.solid-ring-grid input')]
    const values=['8','30']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})) })
    return inputs.map((i)=>i.value)
  })()`)
  await sleep(500)
  await client.evaluate("document.querySelector('.solid-ring-grid .sf-btn')?.click()")
  await sleep(700)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'holes applied', 25000)
  await sleep(1600)
  await shot('102-chamfer-with-holes.png')
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  try { await shot('102-chamfer-error.png') } catch { /* ignore */ }
  killApp(9869)
  process.exit(1)
}
