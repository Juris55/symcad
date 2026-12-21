// Browser check for drawing dimensions: arrow styles, tolerance formats and
// non-overlapping placement in the live SVG preview and the exported PDF.
//
//   node scripts/e2e/drawing-dimensions-check.mjs
//   SYMCAD_AUDIT_LANGUAGES=lv node scripts/e2e/drawing-dimensions-check.mjs
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'ru']
const requested = (process.env.SYMCAD_AUDIT_LANGUAGES ?? '').split(',').map((value) => value.trim()).filter(Boolean)
const LANGUAGES = requested.length ? ALL_LANGUAGES.filter((code) => requested.includes(code)) : ALL_LANGUAGES
const KEEP = process.env.SYMCAD_PDF_KEEP === '1'

const SAMPLES = {
  lv: { arrow: 'Bultiņas', tolerance: 'Pielaides formāts', filled: 'arrow', open: 'open', tick: 'tick', symmetric: 'symmetric', limits: 'limits', basic: 'basic' },
  ru: { arrow: 'Стрелки', tolerance: 'Формат допуска', filled: 'arrow', open: 'open', tick: 'tick', symmetric: 'symmetric', limits: 'limits', basic: 'basic' },
}

const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(200)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const decodePdfPage = (text) => {
  const cmap = text.match(/begincmap[\s\S]*?endcmap/)?.[0] ?? ''
  const map = new Map()
  for (const match of cmap.matchAll(/<([0-9A-F]{4})> <([0-9A-F]{4})>/g)) map.set(match[1], String.fromCharCode(parseInt(match[2], 16)))
  return [...text.matchAll(/stream\n([\s\S]*?)\nendstream/g)]
    .map((match) => match[1])
    .filter((stream) => stream.includes('BT /F1'))
    .map((stream) => {
      let output = ''
      for (const match of stream.matchAll(/<([0-9A-F]+)> Tj/g)) {
        const hex = match[1]
        for (let index = 0; index < hex.length; index += 4) output += map.get(hex.slice(index, index + 4)) ?? '?'
      }
      return output
    })
    .join(' ')
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-dimensions', windowSize: '1600,1000', readyTimeoutMs: 120000 })
  const { client } = harness
  const ev = (code) => client.evaluate(code)
  const js = (value) => JSON.stringify(value)

  for (const language of LANGUAGES) {
    const sample = SAMPLES[language]
    await ev(`(() => {
      localStorage.clear()
      localStorage.setItem('symcad-settings', JSON.stringify({ state: { language: ${js(language)} }, version: 0 }))
      localStorage.setItem('symcad-language', ${js(language)})
      return true
    })()`)
    await client.send('Page.reload', { ignoreCache: true })
    await sleep(1200)
    await waitFor(async () => (await ev('document.body.innerText.length')) > 200, `reload ${language}`, 60000)
    await sleep(400)
    await ev("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await ev("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"insert\"]'))"), `workspace ${language}`)
    await sleep(300)
    await ev("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
    await waitFor(async () => (await ev("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2, `demo bodies ${language}`, 20000)
    await sleep(700)
    await ev("(() => { window.__errors = []; window.addEventListener('error', (event) => window.__errors.push(String(event.error?.stack ?? event.message))); window.addEventListener('unhandledrejection', (event) => window.__errors.push(String(event.reason?.stack ?? event.reason))); const original = console.error; console.error = (...args) => { window.__errors.push(args.map((value) => String(value)).join(' ')); original(...args) }; return true })()")

    await ev(`(() => {
      window.__exports = []
      if (!window.symcad) return false
      const base = window.symcad
      window.symcad = new Proxy(base, {
        get(target, property, receiver) {
          if (property === 'exportFile') return async (request) => {
            window.__exports.push(request)
            return { canceled: false, filePath: 'C:/tmp/' + (request?.suggestedName ?? 'file') }
          }
          return Reflect.get(target, property, receiver)
        },
      })
      return true
    })()`)

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await ev("(() => { document.querySelector('[data-tab=\"tools\"]')?.click(); return true })()")
      await sleep(400)
      const clicked = await ev("(() => { const button = document.querySelector('[data-command=\"advancedTools\"]'); button?.click(); return Boolean(button) })()")
      if (clicked) {
        const deadline = Date.now() + 2000
        while (Date.now() < deadline) {
          if (await ev("Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]'))")) break
          await sleep(150)
        }
        if (await ev("Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]'))")) break
      }
      await sleep(500)
    }
    const dialogState = await ev("(() => { const dialog = document.querySelector('[role=\"dialog\"]'); return { dialogs: document.querySelectorAll('[role=\"dialog\"]').length, hasPane: Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]')), paneCount: document.querySelectorAll('[data-adv-pane]').length, html: dialog ? dialog.outerHTML.slice(0, 400) : '', errors: window.__errors || [] } })()")
    check(dialogState.hasPane, `${language}: advanced tools dialog opens`, dialogState)
    if (!(await ev("Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]'))"))) throw new Error('advanced dialog did not open')
    await sleep(200)
    await ev("(() => { document.querySelector('[role=\"dialog\"] [data-tab-key=\"drawings\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('[data-adv-pane]'))"), 'drawings pane')
    await sleep(300)

    const options = await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const selectFor = (labelText) => {
        const span = [...pane.querySelectorAll('span')].find((el) => (el.textContent || '').trim() === labelText)
        return span?.parentElement?.querySelector('select') ?? null
      }
      const arrow = selectFor(${js(sample.arrow)})
      const tolerance = selectFor(${js(sample.tolerance)})
      return {
        arrow: arrow ? [...arrow.options].map((option) => option.value) : [],
        tolerance: tolerance ? [...tolerance.options].map((option) => option.value) : [],
        arrowValue: arrow?.value ?? '',
        toleranceValue: tolerance?.value ?? '',
      }
    })()`)
    check(options.arrow.join(',') === 'arrow,open,tick', `${language}: arrow style select has filled, open and tick arrows`, options)
    check(options.tolerance.join(',') === 'symmetric,limits,basic', `${language}: tolerance select has symmetric, limits and basic formats`, options)
    check(options.arrowValue === 'arrow' && options.toleranceValue === 'symmetric', `${language}: dimension defaults are filled arrows and ± tolerance`)

    const setSelect = (labelText, value) => ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const span = [...pane.querySelectorAll('span')].find((el) => (el.textContent || '').trim() === ${js(labelText)})
      const select = span?.parentElement?.querySelector('select')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set
      setter.call(select, ${js(value)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)

    const readPreview = async () => ev(`(() => {
      const svg = document.querySelector('[data-adv-pane] div > svg')
      if (!svg) return null
      const texts = [...svg.querySelectorAll('text')].map((el) => ({
        x: Number(el.getAttribute('x')), y: Number(el.getAttribute('y')),
        size: Number(el.getAttribute('font-size')), anchor: el.getAttribute('text-anchor'),
        fill: el.getAttribute('fill'), text: el.textContent || '',
      }))
      return {
        polygons: svg.querySelectorAll('polygon').length,
        lines: svg.querySelectorAll('line').length,
        texts,
      }
    })()`)

    const preview = await readPreview()
    check(Boolean(preview) && preview.polygons > 0, `${language}: filled arrows are drawn as polygons in the preview`, { polygons: preview?.polygons })
    const overlap = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1
    const rectOf = (text) => {
      const width = text.text.length * text.size * 0.56
      const x1 = text.anchor === 'middle' ? text.x - width / 2 : text.anchor === 'end' ? text.x - width : text.x
      return { x1, x2: x1 + width, y1: text.y - text.size * 0.25, y2: text.y + text.size }
    }
    const dimensionTexts = preview.texts.filter((text) => text.fill === '#1f6feb')
    check(dimensionTexts.length >= 6, `${language}: preview shows dimensions`, dimensionTexts.length)
    const dimRects = dimensionTexts.map(rectOf)
    let overlaps = 0
    for (let first = 0; first < dimRects.length; first += 1) {
      for (let second = first + 1; second < dimRects.length; second += 1) {
        if (overlap(dimRects[first], dimRects[second])) overlaps += 1
      }
    }
    check(overlaps === 0, `${language}: no dimension texts overlap each other`, { overlaps })
    const viewLabels = preview.texts.filter((text) => text.fill === '#7a3fa0' && ['Priekšpuse', 'Augša', 'Labā puse', 'Griezums A–A', 'Спереди', 'Сверху', 'Справа', 'Разрез A–A'].includes(text.text))
    let labelOverlaps = 0
    for (const dimRect of dimRects) {
      for (const label of viewLabels) if (overlap(dimRect, rectOf(label))) labelOverlaps += 1
    }
    check(labelOverlaps === 0, `${language}: dimensions do not overlap view labels`, { labelOverlaps, labels: viewLabels.length })

    const exportPdf = async (tag) => {
      await ev('(() => { window.__exports = []; return true })()')
      await ev(`(() => {
        const pane = document.querySelector('[data-adv-pane]')
        const pdf = [...pane.querySelectorAll('button')].find((button) => /pdf/i.test(button.textContent || ''))
        pdf?.click()
        return Boolean(pdf)
      })()`)
      await waitFor(async () => (await ev('(window.__exports || []).length')) > 0, `pdf export ${tag}`, 10000)
      const exported = await ev(`(() => {
        const item = window.__exports[window.__exports.length - 1]
        return { name: item?.suggestedName ?? '', data: String(item?.data ?? '') }
      })()`)
      const bytes = Buffer.from(exported.data, 'base64')
      if (KEEP) writeFileSync(`.tmp/dimensions-${tag}.pdf`, bytes)
      const text = bytes.toString('latin1')
      return { text, page: decodePdfPage(text), arrowPaths: /q 0 0\.1 0\.7 rg [\s\S]*? h f Q/.test(text) }
    }

    const filledPdf = await exportPdf(`${language}-filled`)
    check(filledPdf.text.includes('/Count 3') && filledPdf.page.includes('±'), `${language}: default PDF has dimensions with ± tolerance`, { hasTolerance: filledPdf.page.includes('±') })
    check(filledPdf.arrowPaths, `${language}: filled arrowheads are written to the PDF`)

    const changedToTicks = await setSelect(sample.arrow, 'tick') && await setSelect(sample.tolerance, 'limits')
    check(changedToTicks, `${language}: arrow and tolerance selects accept changes`)
    await sleep(400)
    const tickPreview = await readPreview()
    check(tickPreview.polygons === 0, `${language}: tick style removes filled arrow polygons`, { polygons: tickPreview.polygons })
    const limitPdf = await exportPdf(`${language}-limits`)
    check(!limitPdf.page.includes('±') && /59\.3/.test(limitPdf.page) && /58\.7/.test(limitPdf.page), `${language}: limits format writes upper and lower values without ±`, { page: limitPdf.page.slice(0, 220) })
    check(!limitPdf.arrowPaths, `${language}: tick style writes no filled arrowheads to the PDF`)

    const changedToBasic = await setSelect(sample.tolerance, 'basic') && await setSelect(sample.arrow, 'open')
    check(changedToBasic, `${language}: tolerance and arrow selects accept basic/open`)
    await sleep(400)
    const basicPreview = await readPreview()
    check(basicPreview.polygons === 0 && basicPreview.lines > preview.lines, `${language}: open arrows use lines instead of filled polygons`, { lines: basicPreview.lines, initialLines: preview.lines })
    const basicPdf = await exportPdf(`${language}-basic`)
    check(!basicPdf.page.includes('±') && !/59\.3/.test(basicPdf.page) && basicPdf.page.includes('59'), `${language}: basic format writes the nominal value only`, { page: basicPdf.page.slice(0, 220) })

    await ev("(() => { document.querySelector('[role=\"dialog\"] header button')?.click(); return true })()")
    await sleep(250)
  }
} catch (error) {
  check(false, 'browser dimension check failed to finish', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 20).join(' | '))
process.exit(failures.length ? 1 : 0)
