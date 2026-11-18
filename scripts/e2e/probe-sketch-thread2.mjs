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
const setField = async (value) => client.evaluate(`(() => {
  const input = document.querySelector('.sketch-foot .sketch-inline-field input[type="number"]')
  if (!input) return false
  input.focus(); const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  set.call(input, ${JSON.stringify(String(value))}); input.dispatchEvent(new Event('input', { bubbles: true }))
  input.blur(); return true
})()`)

try {
  const one = await launch(9892, 'sketch-thread2')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(500)
  await cmd('circle')
  await waitFor(async () => await exists('.sketch-canvas'), 'sketch')
  await sleep(400)
  await canvasClick(0.5, 0.5); await canvasClick(0.72, 0.5)
  await cmd('patternSketch'); await sleep(250)
  await setField(8); await sleep(250)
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
  const centers = await client.evaluate("document.querySelectorAll('.solid-feature-hole-positions .solid-feature-edge-row').length")
  log('centers rows', centers)
  // Tick the per-row 'Vītne' toggles if any; also tick the global checkbox.
  await client.evaluate("(() => { const tabs=[...document.querySelectorAll('.solid-tabs [role=tab]')]; const hit=tabs.find((t)=>/Vītne/i.test(t.innerText)); hit?.click(); return Boolean(hit) })()")
  await sleep(250)
  const ticked = await client.evaluate(`(() => {
    const label = [...document.querySelectorAll('.solid-feature-check')].find((el) => /vītni|thread/i.test(el.innerText || ''))
    const box = label?.querySelector('input[type=checkbox]')
    if (box && !box.checked) box.click()
    const toggles = [...document.querySelectorAll('.solid-feature-layer .solid-side-toggle')].map((b) => b.innerText.trim()).slice(0, 12)
    return { checked: Boolean(box?.checked), toggles }
  })()`)
  log('thread tick', JSON.stringify(ticked))
  await sleep(400)
  await click('.solid-feature-layer .sf-btn.accent')
  const dialogGone = await (async () => { try { await waitFor(async () => !(await exists('.solid-feature-layer')), 'apply', 20000); return true } catch { return false } })()
  log('apply dialog closed', dialogGone)
  await sleep(400)
  const toast = await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")
  log('toast', JSON.stringify(toast))
  // Reopen the Hole dialog: it loads the stored hole list as its initial state.
  await cmd('hole'); await sleep(800)
  const reopened = await client.evaluate(`(() => ({
    dataHoles: document.querySelector('.solid-feature-layer')?.getAttribute('data-holes'),
    rows: [...document.querySelectorAll('.solid-hole-row')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()).slice(0, 10),
  }))()`)
  log('reopened hole list', JSON.stringify(reopened))
  await exitChild(one.child, 800)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9892)
  process.exit(1)
}
