/**
 * Localized screenshots for the 0.13.77 AutoTrace OCR tutorial image.
 * Captures the real app UI in each of the eight interface languages with a
 * loaded drawing, recognized labels and manual 1:1 calibration:
 *   node scripts/e2e/localized-autotrace-ocr-shots.mjs [lv en ...]
 */
import { writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { log, root } from './lib.mjs'
import { startHarness } from './harness.mjs'

const finalDir = join(root, 'assets', 'tutorial')
// Write to a temp folder first: adding files to assets/tutorial reloads the
// Vite app-harness through the tutorial image glob and would reset the UI.
const dir = join(root, '.tmp', 'autotrace-ocr-shots')
mkdirSync(finalDir, { recursive: true })
mkdirSync(dir, { recursive: true })
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const OCR_FONT = {
  '0': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
}

const W = 400
const H = 300
const paint = Buffer.alloc(W * H * 4, 255)
const ink = (x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return
  const index = (y * W + x) * 4
  paint[index] = 0
  paint[index + 1] = 0
  paint[index + 2] = 0
  paint[index + 3] = 255
}
// Rectangle 240 × 144 px with 5 px strokes.
for (let x = 78; x <= 322; x++) {
  for (let y = 98; y <= 102; y++) ink(x, y)
  for (let y = 242; y <= 246; y++) ink(x, y)
}
for (let y = 98; y <= 246; y++) {
  for (let x = 78; x <= 82; x++) ink(x, y)
  for (let x = 318; x <= 322; x++) ink(x, y)
}
const paintText = (text, x0, y0, scale = 2) => {
  let advance = 0
  for (const char of text) {
    const rows = OCR_FONT[char]
    if (!rows) continue
    const width = Math.max(...rows.map((row) => row.length))
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        if (rows[y][x] !== '1') continue
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) ink(x0 + advance + x * scale + sx, y0 + y * scale + sy)
        }
      }
    }
    advance += (width + 1) * scale
  }
}
const paintTextRotatedCCW = (text, cx, cy, scale = 2) => {
  const advance = 6 * scale
  const uprightWidth = text.length * advance - scale
  const uprightHeight = 7 * scale
  const cols = uprightHeight
  const rows = uprightWidth
  const left = Math.round(cx - cols / 2)
  const top = Math.round(cy - rows / 2)
  const uprightInk = (x, y) => {
    if (x < 0 || x >= uprightWidth || y < 0 || y >= uprightHeight) return false
    const charIndex = Math.floor(x / advance)
    const localX = x - charIndex * advance
    if (localX >= 5 * scale) return false
    const pattern = OCR_FONT[text[charIndex]]
    if (!pattern) return false
    return pattern[Math.floor(y / scale)]?.[Math.floor(localX / scale)] === '1'
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (uprightInk(uprightWidth - 1 - row, col)) ink(left + col, top + row)
    }
  }
}
paintText('100', 171, 62, 2)
paintTextRotatedCCW('60', 46, 172, 2)
const picturePng = await sharp(paint, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer()
const pictureBase64 = picturePng.toString('base64')

let harness
const ev = (expr) => harness.ev(expr)
const waitFor = async (fn, label, timeout = 30000) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    try { if (await fn()) return true } catch { /* retry */ }
    await sleep(180)
  }
  throw new Error(`timeout: ${label}`)
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const shot = async (language) => {
  const result = await harness.client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-v77-autotrace-ocr.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, 'v77-autotrace-ocr.png'), buffer)
  log(language, 'shot', 'v77-autotrace-ocr', `${buffer.length} bytes`)
}

const resetToStart = async (language) => {
  await ev('window.location.reload()')
  await sleep(700)
  await waitFor(async () => (await ev('document.body.innerText.length')) > 200 && await exists('.start-screen'), 'start screen')
  await sleep(400)
  await ev(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(700)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(700)
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  try {
    if (!harness) harness = await startHarness({ prefix: 'autotrace-ocr-shots', windowSize: '1600,1000', readyTimeoutMs: 90000 })
    await resetToStart(language)
    await click('[data-action="tree-create-sketch"]')
    await waitFor(() => exists('.sketch-pad'), 'sketch pad')
    await sleep(500)
    const loaded = await ev(`(() => {
      const input = document.querySelector('[data-sketch-picture-input]')
      if (!input) return 'no-input'
      const binary = atob(${JSON.stringify(pictureBase64)})
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      const file = new File([bytes], 'drawing.png', { type: 'image/png' })
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (loaded !== true) throw new Error('picture load failed: ' + JSON.stringify(loaded))
    await waitFor(async () => {
      const text = await ev("document.querySelector('[data-sketch-ocr-values]')?.textContent || ''")
      return text.includes('100') && text.includes('60') && await exists('[data-sketch-calibrate]')
    }, 'OCR values and calibration panel', 30000)
    await sleep(400)
    const ocrText = await ev("document.querySelector('[data-sketch-ocr-values]')?.textContent || ''")
    const prepared = await ev(`(() => {
      const input = document.querySelector('[data-sketch-calibrate-value]')
      if (!input) return false
      const setInput = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setInput.call(input, '100')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (prepared !== true) throw new Error('calibration input not found')
    await sleep(200)
    const clicked = await ev("(() => { const button = document.querySelector('[data-sketch-calibrate-apply]'); if (!button || button.disabled) return false; button.click(); return true })()")
    if (clicked !== true) throw new Error('calibration button disabled')
    let notice = ''
    for (let attempt = 0; attempt < 25; attempt += 1) {
      notice = await ev("document.body.innerText.split('\\n').find((line) => line.includes('1:1')) || ''")
      if (notice) break
      await sleep(20)
    }
    log(language, 'ocr', ocrText, 'notice=', notice)
    await shot(language)
    await ev("document.querySelector('.sketch-head-actions button:last-child')?.click()")
    await waitFor(async () => !(await exists('.sketch-pad')), 'sketch closed')
    await sleep(400)
    log(language, 'done')
  } catch (error) {
    log('FAIL', language, String(error?.stack || error))
    process.exitCode = 1
    try { await ev('window.location.reload()') } catch { /* ignore */ }
  }
}

harness?.close()
for (const name of readdirSync(dir)) {
  if (name.endsWith('.png')) copyFileSync(join(dir, name), join(finalDir, name))
}
process.exit(process.exitCode ?? 0)
