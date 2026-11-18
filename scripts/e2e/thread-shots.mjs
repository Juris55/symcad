import { writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9383)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
// Start the library test from an empty library so the screenshot is not noisy.
rmSync(join(root, '.tmp', 'e2e', 'data-thread-shots', 'library.json'), { force: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${note === undefined ? '' : JSON.stringify(note).slice(0, 260)}`)
}
const shot = async (name) => {
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}

const clickText = (selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: items.map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 30) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const clickTitle = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test(b.getAttribute('title') || '') || re.test(b.getAttribute('aria-label') || ''))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: hit.getAttribute('title') || hit.getAttribute('aria-label') }
})()`)

const setNumber = (labelPattern, value, scope = null) => client.evaluate(`(async () => {
  const re = new RegExp(${JSON.stringify(labelPattern)}, 'i')
  const root = ${scope ? `document.querySelector(${JSON.stringify(scope)})` : 'document'}
  if (!root) return { ok: false, note: 'no scope' }
  const input = [...root.querySelectorAll('input')].find((el) => re.test(el.getAttribute('aria-label') || ''))
  if (!input) return { ok: false }
  input.focus()
  await new Promise((resolve) => setTimeout(resolve, 60))
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, String(${JSON.stringify(value)}))
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 80))
  // NumberRow/QuickNumber commit on blur, so blur a genuinely focused field.
  input.blur()
  await new Promise((resolve) => setTimeout(resolve, 40))
  return { ok: true, label: input.getAttribute('aria-label'), value: input.value }
})()`)

const setName = (labelPattern, value) => client.evaluate(`(async () => {
  const re = new RegExp(${JSON.stringify(labelPattern)}, 'i')
  const input = [...document.querySelectorAll('input')].find((el) => re.test(el.getAttribute('aria-label') || ''))
  if (!input) return { ok: false }
  input.focus()
  await new Promise((resolve) => setTimeout(resolve, 60))
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 80))
  input.blur()
  return { ok: true }
})()`)

const meshCount = async () => Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0

const pickMesh = async (index) => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]
  const row = rows[${index}]
  if (!row) return false
  row.click()
  return true
})()`)

const clearScene = async () => {
  await client.evaluate("(() => { const hit = [...document.querySelectorAll('.browser-toolbar button')].find((b) => /dizain|design/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(800)
}

const orbit = async (dx, dy) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.viewport')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return false
  const x = rect.x + rect.w * 0.55
  const y = rect.y + rect.h * 0.5
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  for (let step = 1; step <= 8; step += 1) {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + (dx * step) / 8, y: y + (dy * step) / 8, button: 'left', buttons: 1 })
    await sleep(25)
  }
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + dx, y: y + dy, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(300)
  return true
}

const createThreadPart = async (chip, params = []) => {
  const opened = await clickText('.su-commandbar-button', 'Vītne')
  if (!opened.ok) return { ok: false, note: opened }
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'thread builder')
  await sleep(300)
  const picked = await clickText('.part-builder-modal button', chip)
  await sleep(300)
  const created = await clickText('.part-builder-modal button', 'izveidot')
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'builder closed')
  await sleep(1800)
  // Set the dimensions on the created part: each live rebuild gets time to
  // finish so rapid edits never cancel each other.
  for (const [label, value] of params) {
    const applied = await setNumber(label, value)
    log('thread param', label, value, JSON.stringify(applied))
    await sleep(1600)
  }
  const built = await client.evaluate(`(() => Object.fromEntries([...document.querySelectorAll('input')]
    .filter((el) => ['Diametrs', 'Garums', 'Solis', 'Augstums'].includes(el.getAttribute('aria-label') || ''))
    .map((el) => [el.getAttribute('aria-label'), el.value])))()`)
  log('part values', JSON.stringify(built))
  return { ok: picked.ok && created.ok, picked, created, built }
}

const zoomIn = async (times = 2) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector('.viewport')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  })()`)
  if (!rect) return
  for (let step = 0; step < times; step += 1) {
    await client.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel', x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, deltaX: 0, deltaY: -240,
    })
    await sleep(220)
  }
}

try {
  const one = await launch(port, 'thread-shots')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  await client.evaluate("(() => { const tabs = [...document.querySelectorAll('.workspace-tab')]; tabs.find((t) => /cietvielas|solid/i.test(t.innerText))?.click(); return true })()")
  await sleep(400)

  // Bolt with an external thread.
  const bolt = await createThreadPart('Skrūve', [['^Diametrs', 20], ['^Garums', 60], ['^Solis', 2.5]])
  record('Skrūve izveidota', bolt.ok && (await meshCount()) === 1, bolt)
  await sleep(400)
  await clickTitle('ietilpin|fit')
  await sleep(1300)
  await orbit(-160, 90)
  await zoomIn(1)
  await shot('22-skruve-vitne.png')

  // Hex nut with the internal thread visible.
  const nut = await createThreadPart('Uzgrieznis', [['^Diametrs', 20], ['^Augstums', 16], ['^Solis', 2.5]])
  record('Uzgrieznis izveidots', nut.ok && (await meshCount()) === 2, nut)
  await pickMesh(1)
  await setNumber('Novietojums X|Position X', 46)
  await setNumber('Novietojums Z|Position Z', 22)
  await sleep(900)
  await clickTitle('augša|top')
  await sleep(1200)
  await shot('23-uzgrieznis-vitne.png')
  await setNumber('Rotācija X|Rotation X', 65)
  await setNumber('Rotācija Y|Rotation Y', 28)
  await sleep(900)
  await clickTitle('ietilpin|fit')
  await sleep(1000)
  await shot('23b-uzgrieznis-sans.png')

  // Threaded rod with an internal threaded bore.
  const rod = await createThreadPart('Stienis', [['^Diametrs', 20], ['^Garums', 46], ['^Solis', 2.5]])
  record('Stienis ar caurumu izveidots', rod.ok && (await meshCount()) === 3, rod)
  await pickMesh(2)
  await setNumber('Novietojums X|Position X', -52)
  await setNumber('Novietojums Z|Position Z', 26)
  await setNumber('Rotācija X|Rotation X', 74)
  await sleep(900)
  await clickTitle('ietilpin|fit')
  await sleep(700)
  await zoomIn(1)
  await shot('24-stienis-ar-vitni.png')

  // A plate from a sketch with a threaded and a plain hole.
  await clearScene()
  await clickText('.su-commandbar-button', 'Kaste')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box builder')
  await sleep(300)
  const boxCreate = await clickText('.part-builder-modal button', 'izveidot')
  log('box create', JSON.stringify(boxCreate))
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'box closed')
  await sleep(1200)
  log('box mesh count', await meshCount())
  await pickMesh(0)
  await setNumber('^Platums', 90)
  await sleep(700)
  await setNumber('^Augstums', 26)
  await sleep(700)
  await setNumber('^Dziļums', 70)
  await sleep(1200)
  await setName('Nosaukums|Name', 'Plāksne ar vītni')
  await sleep(500)

  // Threaded hole in the middle.
  const hole = await clickText('.su-commandbar-button', 'Caurums')
  log('hole command', JSON.stringify(hole))
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog')
  await sleep(500)
  const threaded = await client.evaluate(`(() => {
    const label = [...document.querySelectorAll('.solid-feature-check')].find((el) => /vītni|thread/i.test(el.innerText || ''))
    const box = label?.querySelector('input[type=checkbox]')
    if (!box) return { ok: false }
    if (!box.checked) box.click()
    return { ok: true, checked: box.checked }
  })()`)
  log('thread checkbox', JSON.stringify(threaded))
  await clickText('.sf-btn.accent', '')
  await sleep(2500)

  // A plain hole offset to the corner.
  await clickText('.su-commandbar-button', 'Caurums')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole dialog 2')
  await sleep(500)
  await client.evaluate(`(() => {
    const label = [...document.querySelectorAll('.solid-feature-check')].find((el) => /vītni|thread/i.test(el.innerText || ''))
    const box = label?.querySelector('input[type=checkbox]')
    if (box?.checked) box.click()
    return true
  })()`)
  await setNumber('Nobīde X|Offset X', 28, '.solid-feature-layer')
  await setNumber('Nobīde Z|Offset Z', 20, '.solid-feature-layer')
  await sleep(500)
  await clickText('.sf-btn.accent', '')
  await sleep(2500)
  await clickTitle('ietilpin|fit')
  await sleep(700)
  await orbit(60, -45)
  await zoomIn(1)
  await shot('25-plaksne-ar-vitni.png')

  // Add the plate to the part library and confirm the entry appears.
  const addLib = await clickText('button', 'pievienot bibliotēkai')
  log('add to library', JSON.stringify(addLib))
  await sleep(900)
  await clickText('button', 'Daļu bibliotēka')
  await sleep(900)
  const library = await client.evaluate(`(() => {
    const modal = document.querySelector('.library-modal')
    if (!modal) return null
    return {
      items: [...modal.querySelectorAll('button')].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 12),
      text: (modal.innerText || '').replace(/\\s+/g, ' ').slice(0, 200),
    }
  })()`)
  record('Daļa pievienota bibliotēkai', !!library && /ievietot/i.test(library.text), library)
  await shot('26-dalu-biblioteka.png')

  await exitChild(one.child, 0)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) { try { await shot('99-thread-shots-error.png') } catch { /* ignore */ } }
  process.exit(1)
}
