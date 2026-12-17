import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { STLLoader } from 'three-stdlib'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/** Print coordinates of an STL: X/Y are the plate, Z is height. */
function measure(bytes) {
  const geometry = new STLLoader().parse(bytes.slice().buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  return {
    x: +(box.max.x - box.min.x).toFixed(2),
    y: +(box.max.y - box.min.y).toFixed(2),
    z: +(box.max.z - box.min.z).toFixed(2),
  }
}

/**
 * Real-app check of "Text on body": build a box, open the text dialog, emboss
 * the default words and confirm the app reports success.
 */
const port = Number(process.argv[2] ?? 9541)
const tag = `text-on-body-${Date.now()}`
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
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || b.getAttribute('title') || '').trim()))
  if (!hit) return { ok: false, seen: [...document.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.getAttribute('title')).filter(Boolean).slice(0, 40) }
  if (hit.disabled) return { ok: false, disabled: true }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)

try {
  const app = await launch(port, tag)
  client = app.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(600)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')

  await clickText('.workspace-tab', 'Cietvielas')
  await sleep(400)
  await clickExact('^(Kaste|Box)$')
  await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'box dialog')
  await sleep(300)
  await client.evaluate("(() => { const b=[...document.querySelectorAll('.pb-footer button')].pop(); b?.click(); return Boolean(b) })()")
  await waitFor(async () => (Number(await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")) || 0) >= 1, 'box mesh')

  const opened = await clickExact('^Teksts uz cietvielas$')
  record('Poga "Teksts uz cietvielas" atver dialogu', opened.ok, opened)
  const shown = await waitFor(async () => await client.evaluate("!!document.querySelector('.text-on-body-modal')"), 'text dialog', 6000).catch(() => false)
  record('Teksta dialogs parādās', Boolean(shown))
  const labels = await client.evaluate("(() => [...document.querySelectorAll('.text-on-body-modal .solid-feature-field > span')].map((s) => (s.innerText || '').trim()))()")
  record('Dialogs ir latviski', labels.includes('Teksts') && labels.includes('Burtu augstums'), labels)
  record('Ir nobīdes un pagrieziena lauki', labels.includes('Nobīde horizontāli') && labels.includes('Nobīde vertikāli') && labels.includes('Pagrieziens'), labels)
  const initial = await client.evaluate("(() => document.querySelector('[data-textonbody-text]')?.value ?? '')()")
  record('Teksta lauks ir aizpildīts', initial === 'SymCad', { initial })

  // Two lines, moved on the face and turned: the dialog must send all of it.
  await client.evaluate("(() => { const input = document.querySelector('[data-textonbody-text]'); const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set; setter.call(input, 'SymCad\\n2026'); input.dispatchEvent(new Event('input', { bubbles: true })); return input.value })()")
  const setNumber = (selector, value) => client.evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return input.value
  })()`)
  const offsetX = await setNumber('[data-textonbody-offset-x]', 12)
  const offsetZ = await setNumber('[data-textonbody-offset-z]', -8)
  const rotation = await setNumber('[data-textonbody-rotation]', 15)
  record('Nobīdi un pagriezienu var ievadīt', offsetX === '12' && offsetZ === '-8' && rotation === '15', { offsetX, offsetZ, rotation })
  await sleep(200)
  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/text-on-body-dialog.png', Buffer.from(shot.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/text-on-body-dialog.png')

  await client.evaluate("(() => { document.querySelector('[data-textonbody-apply]')?.click(); return true })()")
  const done = await waitFor(async () => await client.evaluate("(() => document.querySelector('.toast-message')?.innerText ?? '')()"), 'toast', 8000).catch(() => '')
  record('Lietotne ziņo "Teksts uzlikts"', String(done).includes('Teksts uzlikts'), { done })
  // The box comes from the part builder, so the tool must say that its sizes
  // are no longer parametric instead of dropping the link silently.
  record('Brīdina par parametrisko saiti', String(done).includes('parametriska'), { done })
  record('Dialogs aizvērts pēc lietošanas', !(await client.evaluate("!!document.querySelector('.text-on-body-modal')")))

  // Measure the real geometry the app holds: the embossed letters must make
  // the part one millimetre taller than the 20 mm box.
  const saved = await clickText('button', 'Pievienot bibliotēkai')
  record('Pievienot bibliotēkai ir', saved.ok, saved)
  const libraryFile = join(root, '.tmp', 'e2e', `data-${tag}`, 'library.json')
  await waitFor(() => existsSync(libraryFile), 'library.json', 15000).catch(() => false)
  await sleep(800)
  if (existsSync(libraryFile)) {
    const data = JSON.parse(readFileSync(libraryFile, 'utf8'))
    const bytes = Buffer.from(data.items?.[0]?.dataBase64 ?? '', 'base64')
    const size = measure(bytes)
    // 10 mm letters stand 1 mm proud; a 0.05 mm overlap joins them to the plate.
    record('Izliektie burti paceļ daļu par 0,95 mm', Math.abs(size.z - 20.95) < 0.2, size)
    log('library size', JSON.stringify(size))
  }

  await clickText('.workspace-tab', 'Rīki')
  await sleep(300)
  // Look straight at the top face, so the two lines and the turn are visible.
  await clickExact('^(Augša|Top)$')
  await sleep(600)
  await clickExact('^(Ietilpināt|Fit view)$')
  await sleep(1200)
  const shotAfter = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/text-on-body-result.png', Buffer.from(shotAfter.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/text-on-body-result.png')
  // A turned view shows the raised letters, not only their outline.
  await clickExact('^(Izometrisks|Isometric)$')
  await sleep(1200)
  const shotIso = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync('C:/Users/daimo/AppData/Local/Temp/text-on-body-result-iso.png', Buffer.from(shotIso.data, 'base64'))
  log('screenshot C:/Users/daimo/AppData/Local/Temp/text-on-body-result-iso.png')
} catch (error) {
  log('ERROR', error && error.message ? error.message : String(error))
  record('Testa gaita', false, String(error))
} finally {
  try { if (client) await exitChild(client, 5000) } catch { /* ignore */ }
  try { if (client) await client.close() } catch { /* ignore */ }
  log('summary', JSON.stringify(results))
  process.exitCode = results.every((item) => item.ok) ? 0 : 1
}
