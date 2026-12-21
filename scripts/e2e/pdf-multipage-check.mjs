// Browser check for multi-page PDF drawings: the assembly sheet plus one page
// per part, with page numbers, in Latvian, Russian, Ukrainian and Kazakh.
//
//   node scripts/e2e/pdf-multipage-check.mjs
//   SYMCAD_AUDIT_LANGUAGES=lv,ru node scripts/e2e/pdf-multipage-check.mjs
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'ru', 'uk', 'kk']
const requested = (process.env.SYMCAD_AUDIT_LANGUAGES ?? '').split(',').map((value) => value.trim()).filter(Boolean)
const LANGUAGES = requested.length ? ALL_LANGUAGES.filter((code) => requested.includes(code)) : ALL_LANGUAGES
const KEEP = process.env.SYMCAD_PDF_KEEP === '1'

const SAMPLES = {
  lv: { title: 'Kaste ar vāciņu — montāža', page: 'Lapa', multipage: 'Montāža un katra detaļa atsevišķā lapā' },
  ru: { title: 'Коробка с крышкой — сборка', page: 'Лист', multipage: 'Сборка и каждая деталь на отдельном листе' },
  uk: { title: 'Коробка з кришкою — складання', page: 'Аркуш', multipage: 'Складання та кожна деталь на окремому аркуші' },
  kk: { title: 'Қақпағы бар қорап — құрастыру', page: 'Бет', multipage: 'Құрастыру және әр бөлшек жеке бетте' },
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

/** Decode text runs of each page content stream through the PDF ToUnicode CMap. */
const decodePdfPages = (text) => {
  const cmap = text.match(/begincmap[\s\S]*?endcmap/)?.[0] ?? ''
  const map = new Map()
  for (const match of cmap.matchAll(/<([0-9A-F]{4})> <([0-9A-F]{4})>/g)) {
    map.set(match[1], String.fromCharCode(parseInt(match[2], 16)))
  }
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
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-pdf-multipage', windowSize: '1600,1000', readyTimeoutMs: 120000 })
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

    // Open the two-body demo so the drawing has an assembly and separate parts.
    await ev("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
    await waitFor(async () => (await ev("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2, `demo bodies ${language}`, 20000)
    await sleep(700)
    const partNames = await ev("(() => [...window.symcadDebugState()].map((mesh) => mesh.name))()")
    check(partNames.length >= 2, `${language}: demo has an assembly and parts`, partNames)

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

    await ev("(() => { document.querySelector('[data-tab=\"tools\"]')?.click(); return true })()")
    await sleep(180)
    await ev("(() => { document.querySelector('[data-command=\"advancedTools\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('[role=\"dialog\"] [data-adv-pane]'))"), 'advanced dialog')
    await sleep(200)
    await ev("(() => { document.querySelector('[role=\"dialog\"] [data-tab-key=\"drawings\"]')?.click(); return true })()")
    await waitFor(async () => await ev("Boolean(document.querySelector('[data-adv-pane]'))"), 'drawings pane')
    await sleep(250)

    const checkbox = await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const labels = [...pane.querySelectorAll('label')]
      const label = labels.find((item) => (item.textContent || '').includes(${js(sample.multipage)}))
      const input = label?.querySelector('input[type="checkbox"]')
      return { found: Boolean(input), checked: Boolean(input?.checked), disabled: Boolean(input?.disabled) }
    })()`)
    check(checkbox.found && checkbox.checked && !checkbox.disabled, `${language}: multi-page option is on by default`, checkbox)

    const filled = await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const inputs = [...pane.querySelectorAll('input')].filter((el) => el.type !== 'checkbox')
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter.call(inputs[0], ${js(sample.title)})
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
      return inputs[0].value
    })()`)
    check(filled === sample.title, `${language}: drawing title accepts native text`, filled)
    await sleep(650)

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
        return { name: item?.suggestedName ?? '', encoding: item?.encoding ?? '', data: String(item?.data ?? '') }
      })()`)
      const bytes = Buffer.from(exported.data, 'base64')
      if (KEEP) writeFileSync(`.tmp/pdf-multipage-${tag}.pdf`, bytes)
      return { exported, bytes, text: bytes.toString('latin1') }
    }

    const multi = await exportPdf(`${language}-multi`)
    const total = partNames.length + 1
    check(multi.text.includes(`/Count ${total}`), `${language}: PDF has assembly plus one page per part`, { expected: total })
    const pages = decodePdfPages(multi.text)
    check(pages.length === total, `${language}: PDF contains ${total} page content streams`, pages.length)
    check(pages[0]?.includes(`${sample.page} 1/${total}`) && pages[0]?.includes(sample.title), `${language}: assembly page has page number and title`, pages[0]?.slice(0, 160))
    for (let index = 0; index < partNames.length; index += 1) {
      const page = pages[index + 1] ?? ''
      const expectedLabel = `${sample.page} ${index + 2}/${total}`
      const expectedTitle = `${sample.title} — ${partNames[index]}`
      check(page.includes(expectedLabel) && page.includes(expectedTitle), `${language}: part page ${index + 2} has page number and part title`, { expectedLabel, expectedTitle, text: page.slice(0, 200) })
    }

    // Turn the option off and confirm the single-sheet export still works.
    await ev(`(() => {
      const pane = document.querySelector('[data-adv-pane]')
      const label = [...pane.querySelectorAll('label')].find((item) => (item.textContent || '').includes(${js(sample.multipage)}))
      label?.querySelector('input[type="checkbox"]')?.click()
      return true
    })()`)
    await sleep(650)
    const single = await exportPdf(`${language}-single`)
    check(single.text.includes('/Count 1'), `${language}: option off exports a single page`, { count: single.text.match(/\/Count \d+/)?.[0] })
    const singlePages = decodePdfPages(single.text)
    check(singlePages.length === 1 && !singlePages[0].includes(`${sample.page} 1/`), `${language}: single page has no page number`, singlePages[0]?.slice(0, 120))

    await ev("(() => { document.querySelector('[role=\"dialog\"] header button')?.click(); return true })()")
    await sleep(250)
  }
} catch (error) {
  check(false, 'browser multi-page PDF check failed to finish', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 20).join(' | '))
process.exit(failures.length ? 1 : 0)
