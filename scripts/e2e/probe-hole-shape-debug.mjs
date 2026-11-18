import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Focused shape passes: every outline, width/height/angle and head style is
 * applied to a clean box (Ctrl+Z between passes) and any renderer error is
 * captured through a window error hook, so the failing combination is visible.
 */
const port = Number(process.argv[2] ?? 9642)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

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
const errs = () => client.evaluate('JSON.stringify(window.__errs ?? [])')
const openShapeTab = async () => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(500)
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(250)
}

try {
  const one = await launch(port, 'hole-shape-debug')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1000)
  await client.evaluate("(() => { window.__errs = []; window.addEventListener('error', (event) => { window.__errs.push(String(event.message).slice(0, 300)) }); window.addEventListener('unhandledrejection', (event) => { window.__errs.push('rej: ' + String(event.reason).slice(0, 300)) }); return true })()")

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)

  const passes = [
    { name: 'slot-rot0', shape: 'Garencaurums', w: '16', h: '6', rot: '0' },
    { name: 'slot-rot90', shape: 'Garencaurums', w: '16', h: '6', rot: '90' },
    { name: 'slot-rot90-cbore', shape: 'Garencaurums', w: '16', h: '6', rot: '90', type: 'Iegremdējums' },
    { name: 'oval-csink', shape: 'Ovāls', w: '14', h: '8', rot: '-30', type: 'Konusiegremdējums' },
    { name: 'egg', shape: 'Olveidīgs', w: '12', h: '9', rot: '0' },
    { name: 'halfRound', shape: 'Pusapaļš', w: '12', h: '8', rot: '20' },
    { name: 'hex', shape: 'Sešstūris', w: '12', h: '10', rot: '30' },
    { name: 'rect', shape: 'Taisnstūris', w: '18', h: '8', rot: '10' },
    { name: 'round-rot15', shape: 'Apaļš', rot: '15' },
  ]
  for (const pass of passes) {
    await openShapeTab()
    log(pass.name, 'shape', await clickButton(pass.shape))
    await sleep(250)
    if (pass.w) log(' width', await setField('Platums|Width', pass.w))
    if (pass.h) log(' height', await setField('Augstums|Height', pass.h))
    if (pass.type) { log(' head', await clickButton(pass.type)); await sleep(250) }
    log(' rotation', await setField('Pagrieziens|Rotation', pass.rot))
    await sleep(250)
    await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
    await sleep(250)
    log(' new hole', await clickButton('Jauns caurums'))
    await sleep(350)
    if (pass.type) {
      await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
      await sleep(200)
      log(' head row', await clickButton(pass.type))
      await sleep(200)
      await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
      await sleep(200)
    }
    await client.evaluate("(() => { window.__errs = []; return true })()")
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), `apply ${pass.name}`, 120000)
    await sleep(1800)
    const result = await client.evaluate(`(() => {
      const mesh = window.symcadDebugState?.()?.[0] ?? null
      const hole = (mesh?.holeFeature?.holes ?? []).at(-1) ?? null
      return {
        verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
        hole: hole ? { shape: hole.holeShape, w: hole.holeWidth, h: hole.holeHeight, rot: hole.holeRotation, type: hole.holeType } : null,
        toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
      }
    })()`)
    log(pass.name, 'RESULT', JSON.stringify(result), 'errs', await errs())
    // Undo this pass so the next one starts from a clean box.
    await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })); return true })()")
    await sleep(1200)
  }

  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('errs', await errs()) } catch { /* ignore */ }
  process.exit(1)
}
