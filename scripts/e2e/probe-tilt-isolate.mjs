import { launch, waitFor, exitChild, log, root } from './lib.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** One box, one slanted hole per run (undo between), screenshot each result. */
const port = Number(process.argv[2] ?? 9770)
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const shot = async (name) => {
  await sleep(500)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(image.data, 'base64'))
  log('shot', name)
}
const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const setTab = (index) => client.evaluate(`(() => { document.querySelectorAll('.solid-tabs button')[${index}]?.click(); return true })()`)
const setField = (label, value) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(label)}, 'i')
  const hit = [...document.querySelectorAll('.solid-feature-modal label')].find((label) => re.test(label.innerText || ''))
  if (!hit) return null
  const input = hit.querySelector('input')
  if (!input) return null
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  return hit.innerText.trim().replace(/\\s+/g, ' ')
})()`)
const undo = () => client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); return true })()")
const verts = () => client.evaluate("(() => { const m = document.body.innerText.match(/([0-9][0-9\\s,.]*)\\s*Virsotnes/); return m ? m[1].trim() : null })()")
const openDialog = async () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await clickCommand('^Cietvielas$')
    await sleep(300)
    await clickCommand('^Caurums$')
    try {
      await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 8000)
      await sleep(600)
      return
    } catch {
      await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
      await sleep(1200)
    }
  }
  throw new Error('hole dialog did not open')
}

const CASES = [
  { name: 'round-tilt-30', shape: 'Apaļš', tilt: '30', dir: '0' },
  { name: 'round-tilt-60', shape: 'Apaļš', tilt: '60', dir: '0' },
  { name: 'round-tilt-90', shape: 'Apaļš', tilt: '90', dir: '0' },
  { name: 'slot-tilt-60-cbore', shape: 'Garencaurums', tilt: '60', dir: '0', w: '16', h: '6', type: 'Iegremdējums' },
  { name: 'hex-tilt-45-csink', shape: 'Sešstūris', tilt: '45', dir: '30', w: '12', h: '10', type: 'Konusiegremdējums' },
]

try {
  const one = await launch(port, 'tilt-isolate')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  // The start screen may be the only thing open: click “Jauna detaļa” so a
  // document exists (Escape alone can leave the workspace without one).
  await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-screen button, .start-screen [role=button], .start-screen [role=link], button')].find((b) => /Jauna detaļa/i.test(b.innerText || ''))
    if (hit) { hit.click(); return true }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return false
  })()`)
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(3000)

  log('tab', await clickCommand('^Cietvielas$'))
  await sleep(600)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1500)
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(800)

  for (const pass of CASES) {
    await openDialog()
    await setTab(1)
    await sleep(300)
    log(' shape', pass.shape, await clickButton(pass.shape))
    await sleep(200)
    if (pass.w) await setField('Platums|Width', pass.w)
    if (pass.h) await setField('Augstums|Height', pass.h)
    await setField('Slīpums|Tilt', pass.tilt)
    await setField('Slīpuma virziens|Tilt direction', pass.dir)
    await setTab(0)
    await sleep(200)
    await clickButton('Jauns caurums')
    await sleep(350)
    await setField('Nobīde X', '0')
    await setField('Nobīde Z', '0')
    if (pass.type) {
      await setTab(1)
      await sleep(200)
      await clickButton(pass.type)
      await sleep(200)
    }
    await sleep(300)
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), pass.name, 240000)
    await sleep(2200)
    log(pass.name, 'verts', await verts())
    await shot(`tilt-case-${pass.name}.png`)
    await undo()
    await sleep(2800)
    log(pass.name, 'after undo', await verts())
  }
  log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])'))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
