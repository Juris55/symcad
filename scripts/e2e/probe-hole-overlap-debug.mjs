import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * Minimal repro of the failing second cut: a square bore at the centre, then a
 * slot over the same spot. Renderer errors are captured with a window hook.
 */
const port = Number(process.argv[2] ?? 9643)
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
const state = () => client.evaluate(`(() => ({
  verts: (document.body.innerText.match(/(\\d[\\d\\s]*)\\s*Virsotnes/)||[])[0] ?? null,
  holes: (window.symcadDebugState?.()?.[0]?.holeFeature?.holes ?? []).map((h) => h.holeShape ?? 'round'),
  toasts: [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()),
  errs: window.__errs ?? [],
}))()`)

/** Apply one hole pass and return the state after it. */
const pass = async (shapeLabel, fields) => {
  await clickCommand('^Cietvielas$')
  await sleep(300)
  await clickCommand('^Caurums$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog', 15000)
  await sleep(500)
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[1]?.click(); return true })()")
  await sleep(250)
  log(' shape', await clickButton(shapeLabel))
  await sleep(250)
  for (const [label, value] of fields) {
    if (label === 'head') log(' head', await clickButton(value))
    else log(' field', label, await setField(label, value))
    await sleep(200)
  }
  await client.evaluate("(() => { document.querySelectorAll('.solid-tabs button')[0]?.click(); return true })()")
  await sleep(250)
  log(' new hole', await clickButton('Jauns caurums'))
  await sleep(350)
  await client.evaluate("(() => { window.__errs = []; return true })()")
  await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'apply', 120000)
  await sleep(1800)
  const result = await state()
  log(' RESULT', JSON.stringify(result))
  return result
}

try {
  const one = await launch(port, 'hole-overlap-debug')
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
  await sleep(1500)
  await client.evaluate("(() => { window.__errs = []; window.addEventListener('error', (event) => { window.__errs.push(String(event.message).slice(0, 400)) }); window.addEventListener('unhandledrejection', (event) => { window.__errs.push('rej: ' + String(event.reason).slice(0, 400)) }); return true })()")

  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('box command', await clickCommand('^Kaste$'))
  await sleep(1300)
  log('create box', await clickButton('Izveidot detaļu'))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
  await sleep(900)

  await pass('Kvadrāts', [['Platums|Width', '10'], ['Augstums|Height', '10'], ['Pagrieziens|Rotation', '45']])
  await pass('Garencaurums', [['Platums|Width', '16'], ['Augstums|Height', '6'], ['Pagrieziens|Rotation', '90']])
  await pass('Apaļš', [])

  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  try { log('errs', await client.evaluate('JSON.stringify(window.__errs ?? [])')) } catch { /* ignore */ }
  process.exit(1)
}
