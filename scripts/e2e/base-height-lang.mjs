import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * Real-app check for the part builder base height and for the Run-Tests
 * language: a cylinder must sit on top of a box, and the test rows must show
 * English names instead of the Latvian source keys.
 */
const port = Number(process.argv[2] ?? 9431)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail ?? null).slice(0, 300)}`)
}

let client
const clickText = (selector, text) => client.evaluate(`(() => {
  const hit = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll(${JSON.stringify(selector)})].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 25) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)
const clickExact = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => {
    const label = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()
    return re.test(label)
  })
  if (!hit) return { ok: false, seen: [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.getAttribute('title')).filter(Boolean).slice(0, 80) }
  if (hit.disabled) return { ok: false, disabled: true }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)
const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0
const readPositionY = () => client.evaluate("(() => document.querySelector('[data-property=position-y] input')?.value ?? null)()")
const dialogField = (label) => client.evaluate(`(() => {
  const field = [...document.querySelectorAll('.part-builder-modal .pb-field')].find((f) => (f.innerText || '').toLowerCase().includes(${JSON.stringify(label.toLowerCase())}))
  return { value: field?.querySelector('input')?.value ?? null, text: field?.innerText ?? null }
})()`)
const setDialogField = (label, value) => client.evaluate(`(() => {
  const field = [...document.querySelectorAll('.part-builder-modal .pb-field')].find((f) => (f.innerText || '').toLowerCase().includes(${JSON.stringify(label.toLowerCase())}))
  const input = field?.querySelector('input')
  if (!input) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  input.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
  return true
})()`)
const createPart = () => client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
const workspaceReady = async () => {
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
}

try {
  const app = await launch(port, `base-height-${Date.now()}`)
  client = app.client
  await workspaceReady()

  // 1. Box on the bed.
  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  await clickExact('^(Kaste|Box)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(250)
  await createPart()
  await waitFor(async () => (await meshCount()) >= 1, 'first box')
  await sleep(800)
  const boxY = await readPositionY()
  record('Kaste stāv uz galda', boxY !== null && Math.abs(Number(boxY) + 10) < 0.5, { boxY })

  // 2. Cylinder: the start height field must exist and be pre-filled with the box top.
  await clickExact('^(Cilindrs|Cylinder)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'cylinder dialog')
  await sleep(250)
  const base = await dialogField('Sākuma augstums')
  record('Cilindram ir sākuma augstums', base.value !== null, base)
  record('Sākuma augstums aizpildīts ar 20 mm', base.value !== null && Math.abs(Number(base.value) - 20) < 0.05, base)
  await setDialogField('Sākuma augstums', 20)
  await sleep(250)
  await createPart()
  await waitFor(async () => (await meshCount()) >= 2, 'second part', 8000)
  await sleep(1200)
  const cylinderY = await readPositionY()
  record('Cilindrs ir 20 mm virs galda', cylinderY !== null && Math.abs(Number(cylinderY) - 10) < 0.5, { cylinderY })

  // 3. Screenshot of the stack.
  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  await clickExact('^(Ietilpināt|Fit view)$')
  await sleep(900)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/base-height.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/base-height.png')

  // 4. Switch the interface to English, then read the test rows.
  const settingsOpened = await client.evaluate("(() => { const b=[...document.querySelectorAll('button')].find((x)=>/(Iestatījumi|Settings)$/i.test((x.getAttribute('title')||'').trim())); b?.click(); return Boolean(b) })()")
  record('Iestatījumi atveras', settingsOpened)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.settings-modal')"), 'settings dialog')
  const switched = await client.evaluate(`(() => {
    const select = [...document.querySelectorAll('.settings-modal select')].find((s) => [...s.options].some((o) => o.value === 'en'))
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, 'en')
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  record('Valoda pārslēgta uz angļu', switched)
  await sleep(1200)
  const testsTab = await clickText('.settings-nav button, .settings-modal nav button', 'test')
  record('Run-Tests sadaļa atrasta', testsTab.ok, testsTab)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.selftest-panel')"), 'selftest panel')
  const runClicked = await client.evaluate("(() => { const b=document.querySelector('.selftest-run'); b?.click(); return Boolean(b) })()")
  record('Testi palaisti', runClicked)
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.selftest-row').length")) > 30, 'test rows', 120000)
  const rows = await client.evaluate("(() => [...document.querySelectorAll('.selftest-row')].slice(0, 40).map((r) => ({ name: r.querySelector('.selftest-name')?.innerText ?? '', detail: r.querySelector('.selftest-detail')?.innerText ?? '' })) )()")
  log('first rows', JSON.stringify(rows.slice(0, 4)))
  const latvian = rows.filter((row) => /[āčēģīķļņšūž]/i.test(row.name))
  record('Testu nosaukumi nav latviski', latvian.length === 0, latvian.slice(0, 5))
  const details = rows.filter((row) => row.detail.trim() && !/[āčēģīķļņšūž]/i.test(row.detail))
  record('Rezultāta rinda ir angliski', details.length === rows.length, { count: rows.length, ok: details.length, sample: rows.slice(0, 3) })
  const groupHeads = await client.evaluate("(() => [...document.querySelectorAll('.selftest-group h4')].map((h) => h.innerText.trim()).slice(0, 12))()")
  log('group heads', JSON.stringify(groupHeads))
  record('Grupu nosaukumi angliski', groupHeads.length > 0 && !groupHeads.some((head) => /[āčēģīķļņšūž]/i.test(head)), groupHeads)
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
