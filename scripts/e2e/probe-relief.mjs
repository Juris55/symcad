import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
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
  const one = await launch(9873, 'relief')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate(`(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()`)
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(800)
  await click('[data-tab="solid"]'); await sleep(250); await cmd('cylinder')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await client.evaluate(`(() => { const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]; const values=['100','20']; inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur() }); return true })()`)
  await sleep(1400)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole')
  await sleep(700)
  await viewportClick(0.5, 0.46)
  await sleep(400)
  await client.evaluate("document.querySelectorAll('.solid-tabs button')[1]?.click()")
  await sleep(400)
  const typeButtons = await client.evaluate("[...document.querySelectorAll('.solid-feature-choice')].find((el)=>/Cauruma tips|Hole type/i.test(el.innerText||''))?.innerText ?? ''")
  await client.evaluate(`(() => { const groups=[...document.querySelectorAll('.solid-feature-choice')]; const group=groups.find((el)=>/Cauruma tips|Hole type/i.test(el.innerText||'')); const b=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Konusiegremd|Countersink/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(500)
  const fields = await client.evaluate("[...document.querySelectorAll('[data-field]')].map((el)=>el.getAttribute('data-field'))")
  for (const [key, value] of [['headDiameter','20'],['headDepth','4']]) {
    await client.evaluate(`(() => { const input=document.querySelector('[data-field="${key}"]'); if(!input) return false; input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, '${value}'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
    await sleep(300)
  }
  await sleep(600)
  log('relief fields', JSON.stringify({ typeButtons, fields }))
  await shot('109-konusiegremdejums-logs.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'relief applied', 25000)
  await sleep(1400)
  await shot('110-konusiegremdejums.png')
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  try { await shot('110-konusiegremdejums-error.png') } catch { /* ignore */ }
  killApp(9873)
  process.exit(1)
}
