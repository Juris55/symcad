import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const shot = async (name) => {
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(`docs/screenshots/${name}`, Buffer.from(result.data, 'base64'))
}
const viewportClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.viewport'); const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(800)
}

try {
  const one = await launch(9868, 'ring-ui')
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
  // Cylinder 100 mm diameter, 20 mm high.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('cylinder')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
    const values=['100','20']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); input.blur() })
    return inputs.map((i)=>i.value)
  })()`)
  await sleep(1600)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1300)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)
  // Top view makes the disc and the click point unambiguous.
  await cmd('top'); await sleep(1400)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole')
  await waitFor(async () => await exists('.solid-feature-layer'), 'hole')
  await sleep(700)
  await viewportClick(0.5, 0.5)
  await sleep(400)
  log('after first click', await client.evaluate("document.querySelectorAll('.solid-hole-row').length"))
  // Enable thread and M8 via the Thread tab.
  await client.evaluate("document.querySelectorAll('.solid-tabs button')[2]?.click()")
  await sleep(300)
  await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
  await sleep(300)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M8'); b?.click(); return Boolean(b) })()")
  await sleep(500)
  // Ring section on the Position tab.
  await client.evaluate("document.querySelectorAll('.solid-tabs button')[0]?.click()")
  await sleep(500)
  const ringUI = await client.evaluate(`(() => ({
    inputs: [...document.querySelectorAll('.solid-ring-grid input')].map((el)=>el.value),
    button: document.querySelector('.solid-ring-grid .sf-btn')?.innerText ?? '',
    rows: document.querySelectorAll('.solid-hole-row').length,
  }))()`)
  log('ring ui', JSON.stringify(ringUI))
  await shot('97-probe-ring-before.png')
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.solid-ring-grid input')]
    const values=['8','30']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})) })
    return inputs.map((i)=>i.value)
  })()`)
  await sleep(600)
  await client.evaluate("(() => { document.querySelector('.solid-ring-grid .sf-btn')?.click(); return true })()")
  await sleep(1000)
  log('after ring', await client.evaluate(`(() => ({
    rows: document.querySelectorAll('.solid-hole-row').length,
    radius: document.querySelectorAll('.solid-ring-grid input')[1]?.value,
    text: [...document.querySelectorAll('.solid-hole-row')].map((row)=>row.innerText).slice(0, 3),
  }))()`))
  await shot('98-probe-ring-after.png')
  // Countersink all eight threaded holes: the thread must start below the
  // screw-head recess, not fill it.
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(400)
  await client.evaluate(`(() => { const groups=[...document.querySelectorAll('.solid-feature-choice')]; const group=groups.find((el)=>/Cauruma tips|Hole type/i.test(el.innerText||'')); const b=[...(group?.querySelectorAll('button') ?? [])].find((el)=>/Konusiegremd|Countersink/i.test(el.innerText||'')); b?.click(); return Boolean(b) })()`)
  await sleep(500)
  for (const [key, value] of [['headDiameter', '16'], ['headDepth', '3']]) {
    await client.evaluate(`(() => { const input=document.querySelector('[data-field="${key}"]'); if(!input) return false; input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'${value}'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()`)
    await sleep(300)
  }
  await sleep(700)
  await shot('120-8-caurumi-ar-konusiegremdejumu.png')
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
  await sleep(350)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'ring applied', 25000)
  await sleep(1500)
  await shot('99-probe-ring-applied.png')
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  try { await shot('99-probe-ring-error.png') } catch { /* ignore */ }
  killApp(9868)
  process.exit(1)
}
