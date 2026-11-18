import { writeFileSync } from 'node:fs'
import { launch, waitFor, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PART = 'C:/Users/daimo/Desktop/SymCad/.tmp/e2e/relief-part.symcad'
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)
const shot = async (file) => {
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(file, Buffer.from(image.data, 'base64'))
}

try {
  const one = await launch(9864, 'seats')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(600)
  const opened = await client.evaluate(`window.symcadDebugOpen(${JSON.stringify(PART)})`)
  log('debug open', opened)
  await waitFor(async () => {
    const text = await client.evaluate('document.body.innerText')
    return /\d[\d\s]*Virsotnes/.test(text) ? text.match(/\d[\d\s]*Virsotnes/)[0] : null
  }, 'part loaded', 60000)
  await sleep(800)
  await client.evaluate("document.querySelector('.start-back')?.click()")
  await sleep(600)
  log('title', await client.evaluate("document.querySelector('.document-title-input')?.value"))
  await click('[data-tab="solid"]')
  await sleep(300)
  await click('[data-command="fillet"]')
  await waitFor(async () => exists('.solid-feature-layer'), 'fillet dialog', 15000)
  await sleep(500)
  const check = await client.evaluate(`(() => {
    const box = document.querySelector('.solid-feature-check input[type="checkbox"]')
    if (box && !box.checked) box.click()
    return box ? box.checked : null
  })()`)
  log('hole rim', check)
  await sleep(600)
  const side = await client.evaluate(`(() => {
    const groups = [...document.querySelectorAll('.solid-hole-rim-type')]
    const buttons = groups[0]?.querySelectorAll('.solid-hole-rim-choice button') ?? []
    buttons[2]?.click()
    return buttons.length
  })()`)
  log('both sides', side)
  await sleep(900)
  const radius = await client.evaluate(`(() => {
    const input = document.querySelector('.solid-hole-rim-radius input')
    if (!input) return null
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(input, '6')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return input.value
  })()`)
  log('radius', radius)
  await sleep(500)
  const applied = await client.evaluate(`(() => {
    const button = document.querySelector('.solid-feature-foot .sf-btn.accent')
    if (!button) return 'no apply'
    button.click()
    return 'clicked'
  })()`)
  log('apply', applied)
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'closed', 60000)
  await sleep(3000)
  log('vertices', await client.evaluate("(document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[1]"))
  await shot('docs/screenshots/140-seats-after-apply-top.png')
  await click('[data-tab="tools"]')
  await sleep(250)
  await click('[data-command="viewBottom"]')
  await sleep(1200)
  await shot('docs/screenshots/141-seats-after-apply-bottom.png')
  await click('[data-tab="tools"]')
  await sleep(200)
  await click('[data-command="viewTop"]')
  await sleep(1000)
  await shot('docs/screenshots/142-seats-after-apply-top2.png')
  await killApp()
  log('done')
} catch (error) {
  log('FAIL', error instanceof Error ? error.message : String(error))
  try { await killApp() } catch {}
  process.exitCode = 1
}
