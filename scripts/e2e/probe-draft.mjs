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

try {
  const one = await launch(9874, 'draft')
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
  await client.evaluate(`(() => { const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]; const values=['100','40']; inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur() }); return true })()`)
  await sleep(1400)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)

  await click('[data-tab="solid"]'); await sleep(250); await cmd('draft')
  await waitFor(async () => await exists('.solid-feature-layer'), 'draft')
  await sleep(700)
  await client.evaluate("document.querySelectorAll('.solid-tabs button')[1]?.click()")
  await sleep(300)
  await client.evaluate("(() => { const input=document.querySelector('[data-field=\"angle\"]'); input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,'15'); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.blur(); return true })()")
  await sleep(800)
  await shot('111-slipums-prieksskatijums.png')
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'draft applied', 25000)
  await sleep(1500)
  await shot('112-slipums-piemerots.png')
  await click('[data-tab="solid"]'); await sleep(250); await cmd('draft')
  await waitFor(async () => await exists('.solid-feature-layer'), 'draft reopen')
  await sleep(700)
  await shot('113-slipums-atverots.png')
  log('draft reopen', await client.evaluate("document.querySelector('[data-field=\"angle\"]')?.value ?? ''"), await client.evaluate("Boolean(document.querySelector('.solid-feature-foot .sf-btn.danger'))"))
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9874)
  process.exit(1)
}
