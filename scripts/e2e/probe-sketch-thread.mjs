import { launch, waitFor, exitChild, log, killApp } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const cmd = (k) => click(`[data-command="${k}"]`)
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  hit?.click(); return Boolean(hit)
})()`)
const canvasClick = async (fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.sketch-canvas svg'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(250)
}
const setField = async (selector, value) => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.solid-ring-grid label')].filter((l) => /caurum/i.test(l.innerText))
  const input = rows[0]?.querySelector('input')
  if (!input) return false
  input.focus(); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  set.call(input, ${JSON.stringify(String(value))}); input.dispatchEvent(new Event('input', { bubbles: true }))
  input.blur(); return true
})()`)

try {
  const one = await launch(9891, 'sketch-thread')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(500)
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(400)
  // Big outer circle + 8 small holes in a ring.
  await canvasClick(0.5, 0.5); await canvasClick(0.72, 0.5)
  await cmd('patternSketch'); await sleep(250)
  await setField('.sketch-inline-field input[type="number"]', 8)
  await sleep(250)
  await canvasClick(0.5, 0.5)
  await sleep(500)
  // Extrude.
  await client.evaluate("(() => { const actions=[...document.querySelectorAll('.sketch-head-actions .sketch-action')]; actions[1]?.click(); return actions.length })()")
  await waitFor(async () => await exists('.sketch-solid-panel'), 'solid panel')
  await sleep(250)
  await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.sketch-solid-ops button')]; buttons[0]?.click(); return buttons.length })()")
  await sleep(300)
  await client.evaluate("document.querySelector('.sketch-solid-create')?.click()")
  await waitFor(async () => !(await exists('.sketch-canvas')), 'solid', 20000)
  await sleep(1200)
  await click('[data-tab="solid"]'); await sleep(250); await cmd('hole'); await sleep(700)

  await clickText('.solid-feature-layer .sf-btn', 'skices caurumus')
  await sleep(500)
  const state1 = await client.evaluate(`(() => {
    const layer = document.querySelector('.solid-feature-layer')
    const tabs = [...document.querySelectorAll('.solid-tabs [role=tab]')].map((tab) => ({ tab: tab.innerText.trim(), on: tab.classList.contains('on') }))
    const checks = [...document.querySelectorAll('.solid-feature-check')].map((el) => ({ text: el.innerText.trim().slice(0, 60), checked: !!el.querySelector('input:checked') }))
    return { dataHoles: layer?.getAttribute('data-holes'), rows: document.querySelectorAll('.solid-feature-hole-positions .solid-feature-edge-row').length, tabs, checks }
  })()`)
  log('state after add centers', JSON.stringify(state1))

  // Switch to the thread tab and tick the checkbox the way a user does.
  await client.evaluate("(() => { const tabs=[...document.querySelectorAll('.solid-tabs [role=tab]')]; const hit=tabs.find((t)=>/Vītne|Thread/i.test(t.innerText)); hit?.click(); return Boolean(hit) })()")
  await sleep(300)
  const state2 = await client.evaluate(`(() => {
    const label = [...document.querySelectorAll('.solid-feature-check')].find((el) => /vītni|thread/i.test(el.innerText || ''))
    const box = label?.querySelector('input[type=checkbox]')
    if (box && !box.checked) box.click()
    return { found: Boolean(label), checked: Boolean(box?.checked) }
  })()`)
  log('thread checkbox', JSON.stringify(state2))
  await sleep(600)
  const state3 = await client.evaluate("(() => ({ reliefPreview: true }))()")
  // Read the live preview vertex count of the applied mesh before confirming.
  const clickApply = await clickText('.solid-feature-layer .sf-btn.accent', 'Pielerot') || await clickText('.solid-feature-layer .sf-btn.accent', 'Piemerot') || await click('.solid-feature-layer .sf-btn.accent')
  await sleep(3500)
  await client.evaluate("(() => { const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]; rows[rows.length - 1]?.click(); return rows.length })()")
  await sleep(400)
  const card = await client.evaluate("document.querySelector('.object-card')?.innerText?.replace(/\s+/g,' ').slice(0, 160)")
  log('result card', card)
  await exitChild(one.child, 800)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9891)
  process.exit(1)
}
