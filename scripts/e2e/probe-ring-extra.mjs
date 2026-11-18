import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const shot = async (n) => {
  await sleep(500)
  const r = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, n), Buffer.from(r.data, 'base64'))
}
const viewportClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.viewport'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(800)
  return true
}
const tab = (i) => client.evaluate(`(() => { const b=document.querySelectorAll('.solid-tabs button')[${i}]; b?.click(); return Boolean(b) })()`)

try {
  const one = await launch(9890, 'probe-ring-extra')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate(`(() => {
    const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)
  // Cylinder 100 diameter, 20 height.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('cylinder')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1300)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1600)

  // One threaded hole at the top area.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole dialog')
  await sleep(600)
  await viewportClick(0.5, 0.44)
  await sleep(500)
  await tab(2); await sleep(300)
  await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
  await sleep(300)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M8'); b?.click(); return Boolean(b) })()")
  await sleep(400)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'hole applied')
  await sleep(1200)

  // Reopen and replace with an 8-hole ring.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole reopen')
  await sleep(600)
  await tab(0); await sleep(300)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.solid-ring-grid input')]
    if(inputs.length<2) return false
    const values=['8','30']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})) })
    return true
  })()`)
  await sleep(500)
  await client.evaluate("(() => { document.querySelector('.solid-ring-grid .sf-btn')?.click(); return true })()")
  await sleep(700)
  log('rows before apply', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'ring applied', 25000)
  await sleep(1300)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1600)
  await shot('93-probe-ring-extra.png')
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (e) {
  log('FAIL', String(e))
  try { await shot('93-probe-ring-extra-error.png') } catch { /* ignore */ }
  killApp(9890)
  process.exit(1)
}

