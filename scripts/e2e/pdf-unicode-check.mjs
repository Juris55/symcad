// Browser check for Unicode text in PDF drawings. Runs the real app in the
// harness, switches the interface and drawing texts to all eight languages and
// verifies that the exported PDF embeds the font and maps native characters
// (Latvian, Russian, Ukrainian, Kazakh, German, Lithuanian, Estonian).
//
//   node scripts/e2e/pdf-unicode-check.mjs
//   SYMCAD_AUDIT_LANGUAGES=lv,ru,uk,kk node scripts/e2e/pdf-unicode-check.mjs
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const requested = (process.env.SYMCAD_AUDIT_LANGUAGES ?? '').split(',').map((value) => value.trim()).filter(Boolean)
const LANGUAGES = requested.length ? ALL_LANGUAGES.filter((code) => requested.includes(code)) : ALL_LANGUAGES
const KEEP = process.env.SYMCAD_PDF_KEEP === '1'

const SAMPLES = {
  lv: { title: 'Kaste ar vāciņu — zenera diodes testers', author: 'Jānis Bērziņš', revision: 'Piezīmes par šuvēm' },
  en: { title: 'Box with lid — zener diode tester', author: 'John Smith', revision: 'Weld notes' },
  ru: { title: 'Коробка с крышкой — тестер стабилитрона', author: 'Иван Ёлкин', revision: 'Примечания по швам' },
  de: { title: 'Kasten mit Deckel — Zenerdioden-Tester', author: 'Jürgen Weiß', revision: 'Schweißhinweise' },
  uk: { title: 'Коробка з кришкою — тестер стабілітрона', author: 'Їжак Ґудзь', revision: 'Примітки щодо швів' },
  lt: { title: 'Dėžė su dangteliu — zenerio diodo testeris', author: 'Jonas Šarūnas', revision: 'Suvirinimo pastabos' },
  et: { title: 'Kast koos kaanega — zeneri dioodi tester', author: 'Jüri Kõiv', revision: 'Keevituse märkused' },
  kk: { title: 'Қақпағы бар қорап — стабилитрон сынағышы', author: 'Әлия Қасым', revision: 'Тігістер бойынша ескертпелер' },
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

let harness
try {
  harness = await startHarness({ prefix: 'symcad-pdf-unicode', windowSize: '1600,1000', readyTimeoutMs: 120000 })
  const { client } = harness
  const ev = (code) => client.evaluate(code)
  const js = (value) => JSON.stringify(value)

  const installHarness = async () => {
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
  }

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
    await waitFor(async () => await ev("!document.querySelector('.start-screen') && Boolean(document.querySelector('.workspace-tab[data-tab=\"design\"]'))"), `workspace ${language}`)
    await sleep(300)
    await installHarness()

    // Create a solid part so the drawing has geometry to sheet.
    await ev("(() => { document.querySelector('[data-tab=\"solid\"]')?.click(); return true })()")
    await sleep(150)
    await ev("(() => { document.querySelector('[data-command=\"partBuilder\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('.part-builder-modal'))"), 'part builder')
    await sleep(150)
    await ev("(() => { document.querySelector('.part-builder-modal [data-command=\"pbCreate\"]')?.click(); return true })()")
    await waitFor(async () => await ev("!document.querySelector('.part-builder-modal')"), 'part created')
    await sleep(500)

    await ev("(() => { document.querySelector('[data-tab=\"tools\"]')?.click(); return true })()")
    await sleep(180)
    await ev("(() => { document.querySelector('[data-command=\"advancedTools\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]'))"), 'advanced dialog')
    await sleep(200)
    await ev("(() => { document.querySelector('[role=\"dialog\"] [data-tab-key=\"drawings\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('[data-adv-pane]'))"), 'drawings pane')
    await sleep(250)

    // Put native text into title, author and the revision description.
    const filled = await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const inputs = [...pane.querySelectorAll('input')].filter((el) => !['checkbox', 'file', 'hidden', 'radio'].includes(el.type))
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      const fill = (el, value) => { if (!el) return false; setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); return true }
      const ok = fill(inputs[0], ${js(sample.title)}) && fill(inputs[1], ${js(sample.author)})
      // Revision description is the third field of the revision row (rev, date, description).
      fill(inputs[7], ${js(sample.revision)})
      return { ok, count: inputs.length, title: inputs[0]?.value ?? '', author: inputs[1]?.value ?? '', revision: inputs[7]?.value ?? '' }
    })()`)
    check(filled.title === sample.title && filled.author === sample.author && filled.revision === sample.revision, `${language}: drawing fields accept native text`, filled)
    // Revision rows are debounced by 300 ms before the sheet is rebuilt.
    await sleep(650)

    await ev('(() => { window.__exports = []; return true })()')
    const clicked = await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const buttons = [...pane.querySelectorAll('button')]
      const pdf = buttons.find((button) => /pdf/i.test(button.textContent || ''))
      pdf?.click()
      return Boolean(pdf)
    })()`)
    check(clicked, `${language}: PDF export button found`)
    await waitFor(async () => (await ev('(window.__exports || []).length')) > 0, `pdf export ${language}`, 8000)
    const exported = await ev(`(() => {
      const item = window.__exports[window.__exports.length - 1]
      return { name: item?.suggestedName ?? '', encoding: item?.encoding ?? '', data: String(item?.data ?? '') }
    })()`)
    check(exported.encoding === 'base64' && exported.data.startsWith('JVBERi'), `${language}: PDF export returns PDF data`, { name: exported.name, length: exported.data.length })
    const bytes = Buffer.from(exported.data, 'base64')
    if (KEEP) writeFileSync(`.tmp/pdf-browser-${language}.pdf`, bytes)
    const text = bytes.toString('latin1')
    check(text.startsWith('%PDF-1.4') && text.includes('/Subtype /Type0') && text.includes('/FontFile2') && text.includes('/ToUnicode'), `${language}: PDF embeds a Unicode font and ToUnicode map`)
    const cmap = text.match(/begincmap[\s\S]*?endcmap/)?.[0] ?? ''
    const mapped = new Set()
    for (const match of cmap.matchAll(/<([0-9A-F]{4})> <([0-9A-F]{4})>/g)) mapped.add(match[2])
    const missing = []
    for (const value of [sample.title, sample.author, sample.revision]) {
      for (const character of value) {
        const codePoint = character.codePointAt(0) ?? 0
        if (codePoint < 0x80) continue
        const hex = codePoint.toString(16).padStart(4, '0').toUpperCase()
        if (!mapped.has(hex)) missing.push(character)
      }
    }
    check(missing.length === 0, `${language}: native characters are mapped in the PDF`, missing)
    check(!text.includes('/Helvetica') && !text.includes('/WinAnsiEncoding'), `${language}: PDF does not fall back to WinAnsi text`)
    await ev("(() => { document.querySelector('[role=\"dialog\"] header button')?.click(); return true })()")
    await sleep(250)
  }
} catch (error) {
  check(false, 'browser PDF check failed to finish', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 20).join(' | '))
process.exit(failures.length ? 1 : 0)
