import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
const port = Number(process.argv[2] ?? 9795)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const shot = async (name) => {
  await sleep(600)
  const image = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(root, 'docs', 'screenshots', name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const clickButton = (pattern) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll('button')].find((b) => new RegExp(${JSON.stringify(pattern)}, 'i').test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickCommand = (pattern) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => new RegExp(${JSON.stringify(pattern)}, 'i').test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const setTab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-tabs button')[${index}]?.click(); return true })()`)
const setField = (label, value) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll('.solid-feature-modal label')].find((label) => new RegExp(${JSON.stringify(label)}, 'i').test(label.innerText || ''))
  if (!hit) return null
  const input = hit.querySelector('input')
  if (!input) return null
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
try {
  const one = await launch(port, 'tilt-top')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1000)
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) hit.click()
    return true
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(2500)
  await clickCommand('^Cietvielas$')
  await sleep(500)
  await clickCommand('^Kaste$')
  await sleep(1400)
  await clickButton('Izveidot detaļu')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(1000)
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'dialog', 15000)
  await sleep(500)
  await setTab(1)
  await sleep(300)
  await setField('Slīpums|Tilt', '90')
  await setTab(0)
  await sleep(200)
  await clickButton('Jauns caurums')
  await sleep(350)
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply', 120000)
  await sleep(2500)
  log('top view', await clickCommand('Pamatne XZ'))
  await sleep(1200)
  await shot('tilt-90-top.png')
  log('iso view', await clickCommand('^Izometrija$'))
  await sleep(1000)
  await shot('tilt-90-iso.png')
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  process.exit(1)
}
