// Browser harness test for "Create solid" in a sketch: sweep, revolve and loft.
// Runs against the Vite app-harness in Chrome:
//   npx vite --config vite.harness.config.ts --port 5199
//   chrome --headless=new --window-size=1600,1000 --remote-debugging-port=9334 http://localhost:5199/_app-harness.html
//   node scripts/e2e/sketch-solids-browser.mjs 9334
import fs from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9334)
const SHOTS = process.env.SYMCAD_SHOTS ?? 'C:/Users/daimo/AppData/Local/Temp'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const evaluate = (code) => client.evaluate(code)
let failures = 0
const check = (ok, label) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failures += 1
}

const click = (selector) => evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const clickText = (selector, text) => evaluate(`(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
    .find((button) => (button.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text.toLowerCase())}))
  el?.click()
  return Boolean(el)
})()`)
const waitFor = async (test, ms = 15000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await test()) return true
    await sleep(200)
  }
  return false
}
const canvasBox = () => evaluate("(() => { const el = document.querySelector('.sketch-canvas svg'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
const canvasClick = async (fx, fy) => {
  const box = await canvasBox()
  if (!box) return false
  const x = box.x + box.w * fx
  const y = box.y + box.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(220)
  return true
}
const pressEnter = async () => {
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await sleep(200)
}
const reset = async (language = 'lv') => {
  await client.send('Page.reload', { ignoreCache: false })
  await waitFor(async () => (await evaluate('document.body.innerText.length')) > 200, 25000)
  await sleep(1600)
  await evaluate(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    select.value = ${JSON.stringify(language)}
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(800)
  if (await evaluate("Boolean(document.querySelector('.start-card.primary'))")) {
    await click('.start-card.primary')
    await sleep(900)
  }
}
const startSketch = async () => {
  await evaluate("document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click()")
  await sleep(400)
  await click('.su-commandbar-button[data-command="rect"]')
  return waitFor(() => evaluate("Boolean(document.querySelector('.sketch-canvas'))"), 15000)
}
const rectangle = async (a, b) => {
  await click('.su-commandbar-button[data-command="rect"]')
  await sleep(300)
  await canvasClick(...a)
  await canvasClick(...b)
  await sleep(200)
}
const line = async () => {
  await click('.su-commandbar-button[data-command="line"]')
  await sleep(300)
  await canvasClick(0.2, 0.8)
  await canvasClick(0.8, 0.72)
  await pressEnter()
}
const createSolid = async (operation, language = 'lv') => {
  await clickText('button', language === 'en' ? 'create solid' : 'izveidot cietvielu')
  await sleep(350)
  const labels = {
    sweep: { lv: 'Vilkt', en: 'Sweep' },
    revolve: { lv: 'Griezt', en: 'Revolve' },
    loft: { lv: 'Savienot', en: 'Loft' },
  }
  const label = labels[operation][language] ?? labels[operation].lv
  await clickText('.sketch-solid-ops button', label)
  await sleep(250)
  const started = Date.now()
  await evaluate("document.querySelector('.sketch-solid-create')?.click()")
  const settled = await waitFor(async () => {
    const open = await evaluate("Boolean(document.querySelector('.sketch-canvas'))")
    const issue = await evaluate("Boolean(document.querySelector('.issue-panel'))")
    return !open || issue
  }, 15000)
  const ms = Date.now() - started
  await sleep(500)
  return {
    ms,
    settled,
    closed: !(await evaluate("Boolean(document.querySelector('.sketch-canvas'))")),
    issue: await evaluate("document.querySelector('.issue-panel')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''"),
    toast: await evaluate("document.querySelector('.toast-message')?.innerText.trim() ?? ''"),
  }
}
const shot = async (name) => {
  const image = await client.send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(image.data, 'base64'))
}
const openSketch = async (draw) => {
  const opened = await startSketch()
  if (!opened) return false
  await draw()
  return true
}

try {
  // Every operation builds a body and closes the sketch.
  await reset('lv')
  await openSketch(async () => {
    await rectangle([0.4, 0.34], [0.6, 0.62])
    await line()
  })
  const sweep = await createSolid('sweep')
  check(sweep.closed, `sweep builds a solid (${sweep.ms} ms)`)
  check(sweep.toast.includes('Vilkt pa ceļu'), `sweep toast: ${sweep.toast}`)
  await shot('solid-sweep-browser')

  await reset('lv')
  await openSketch(() => rectangle([0.56, 0.32], [0.76, 0.66]))
  const revolve = await createSolid('revolve')
  check(revolve.closed, `revolve builds a solid (${revolve.ms} ms)`)
  check(revolve.toast.includes('Griezt ap asi'), `revolve toast: ${revolve.toast}`)
  await shot('solid-revolve-browser')

  await reset('lv')
  await openSketch(async () => {
    await rectangle([0.32, 0.32], [0.48, 0.58])
    await rectangle([0.56, 0.4], [0.78, 0.7])
  })
  const loft = await createSolid('loft')
  check(loft.closed, `loft builds a solid (${loft.ms} ms)`)
  check(loft.toast.includes('Savienot profilus'), `loft toast: ${loft.toast}`)
  await shot('solid-loft-browser')

  // A missing sweep path explains itself in Latvian, without raw error codes.
  await reset('lv')
  await openSketch(() => rectangle([0.4, 0.34], [0.6, 0.62]))
  const noPathLv = await createSolid('sweep')
  check(noPathLv.issue.includes('atvērtu polilīniju'), `Latvian sweep error: ${noPathLv.issue}`)
  check(noPathLv.issue.includes('nav atvērta ceļa'), 'Latvian error detail is translated')
  check(!noPathLv.issue.includes('sweep_path'), 'no raw error code in the panel')
  await shot('solid-error-lv-browser')

  // The same failure in English.
  await reset('en')
  await openSketch(() => rectangle([0.4, 0.34], [0.6, 0.62]))
  const noPathEn = await createSolid('sweep', 'en')
  check(noPathEn.issue.includes('open polyline'), `English sweep error: ${noPathEn.issue}`)
  check(noPathEn.issue.includes('no open path'), 'English error detail is translated')
  await shot('solid-error-en-browser')

  // A profile that crosses the revolve axis gets its own localised message.
  await reset('lv')
  await openSketch(() => rectangle([0.3, 0.34], [0.7, 0.66]))
  const axis = await createSolid('revolve')
  check(axis.issue.includes('krusto griešanas asi'), `axis-cross error: ${axis.issue}`)
  check(!axis.issue.includes('axis_cross'), 'axis-cross code stays out of the panel')
  await shot('solid-error-axis-browser')
} catch (error) {
  console.log('FAIL harness error', String(error?.stack ?? error))
  failures += 1
} finally {
  client.close()
}

console.log(failures ? `${failures} FAILED` : 'ALL PASS')
process.exit(failures ? 1 : 0)
