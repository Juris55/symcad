import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9417
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = [
  ['lv', 'SymCad pamācība'],
  ['ru', 'Руководство SymCad'],
  ['en', 'SymCad manual'],
  ['de', 'SymCad Handbuch'],
  ['uk', 'Посібник SymCad'],
  ['lt', 'SymCad vadovas'],
  ['et', 'SymCad käsiraamat'],
  ['kk', 'SymCad нұсқаулығы'],
]

let client
let child
const results = []
const check = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 300))
}

const shot = async (name) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()").catch(() => undefined)
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}

try {
  const one = await launch(port, 'tutorial')
  client = one.client
  child = one.child
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)

  await client.evaluate(`(() => {
    const sel = document.querySelector('.start-nav-language select')
    if (!sel) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(sel, 'lv')
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(700)

  const opened = await client.evaluate(`(() => {
    const hit = [...document.querySelectorAll('.start-card, .start-nav-item')].find((button) => /pamācība/i.test(button.innerText || ''))
    hit?.click()
    return Boolean(hit)
  })()`)
  await waitFor(async () => await client.evaluate("!!document.querySelector('.tutorial-center')"), 'center', 15000)
  await sleep(700)
  check('Pamācība atveras no sākuma ekrāna', opened)

  const base = await client.evaluate(`(() => ({
    topics: document.querySelectorAll('.tutorial-nav-item').length,
    groups: document.querySelectorAll('.tutorial-group-title').length,
    title: document.querySelector('.tutorial-brand strong')?.innerText ?? '',
  }))()`)
  check('118 tēmas vienpadsmit grupās', base.topics === 118 && base.groups === 11, base)

  // The manual also covers the Advanced tools tabs and the new production
  // chapters; each must open with its own localized picture.
  const newTopics = ['whats-new-01376', 'adv-overview', 'adv-exchange', 'adv-fea', 'adv-tnp', 'mfg-materials', 'mfg-catalog', 'mfg-cutlayout', 'mfg-part-ops', 'mfg-fittings', 'settings-updates']
  const present = await client.evaluate(`(() => ${JSON.stringify(newTopics)}.map((id) => Boolean(document.querySelector('[data-topic="' + id + '"]'))))()`)
  check('Pamācībā ir jaunās Paplašināto rīku un Ražošanas nodaļas', present.every(Boolean), present)
  for (const id of newTopics) {
    await client.evaluate(`document.querySelector('[data-topic="${id}"]')?.click()`)
    await waitFor(async () => await client.evaluate(`(() => {
      const imgs = [...document.querySelectorAll('.tutorial-page .tutorial-shot img')]
      return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0)
    })()`), `${id} image`, 15000)
    const shot = await client.evaluate(`document.querySelector('.tutorial-page .tutorial-shot img')?.getAttribute('src') || ''`)
    check(`${id} attēls ir lokalizēts`, /loc-lv-/.test(shot), shot)
  }

  await client.evaluate("document.querySelector('[data-topic=\"sketch\"]')?.click()")
  await waitFor(async () => await client.evaluate("(() => { const imgs=[...document.querySelectorAll('.tutorial-gallery img')]; return imgs.length >= 2 && imgs.every((img) => img.naturalWidth > 0) })()"), 'gallery loaded', 15000)

  await client.evaluate("document.querySelector('.tutorial-shot-open')?.click()")
  await waitFor(async () => await client.evaluate("(() => { const img=document.querySelector('.tutorial-lightbox img'); return !!img && img.naturalWidth > 0 })()"), 'image zoom')
  check('Attēlu var atvērt pilnā izmērā', true)
  await client.evaluate("document.querySelector('.tutorial-lightbox button')?.click()")
  await sleep(350)

  for (const [language, expectedTitle] of languages) {
    await client.evaluate(`(() => {
      const sel = document.querySelector('.tutorial-tools select')
      if (!sel) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(sel, ${JSON.stringify(language)})
      sel.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(650)
    await client.evaluate("document.querySelector('[data-topic=\"sketch\"]')?.click()")
    await sleep(650)
    const state = await client.evaluate(`(() => {
      const images = [...document.querySelectorAll('.tutorial-gallery img')]
      return {
        title: document.querySelector('.tutorial-brand strong')?.innerText ?? '',
        topic: document.querySelector('.tutorial-page h2')?.innerText ?? '',
        detail: document.querySelector('.tutorial-insight p')?.innerText ?? '',
        images: images.map((img) => ({ src: img.getAttribute('src') ?? '', width: img.naturalWidth })),
        nav: document.querySelectorAll('.tutorial-nav-item').length,
      }
    })()`)
    const localized = state.images.some((image) => image.src.includes(`/loc-${language}-sketch`))
    check(`${language}: virsraksts, apraksts un lokalizēts attēls`, state.title === expectedTitle && state.detail.length > 60 && localized && state.images.every((image) => image.width > 0) && state.nav === 118, state)
    await shot(`69-pamaciba-${language}.png`)
  }

  await client.evaluate(`(() => {
    const sel = document.querySelector('.tutorial-tools select')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(sel, 'lv')
    sel.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(550)
  await client.evaluate("document.querySelector('[data-topic=\"gear-spur\"]')?.click()")
  await waitFor(async () => await client.evaluate("(() => { const imgs=[...document.querySelectorAll('.tutorial-gallery img')]; return imgs.length >= 2 && imgs.every((img) => img.naturalWidth > 0) })()"), 'gear gallery')
  check('Zobratu galerijā 2 dažādi attēli', true)
  await shot('72-pamaciba-zobrati.png')

  await client.evaluate("document.querySelector('[data-topic=\"sheet-metal\"]')?.click()")
  await waitFor(async () => await client.evaluate("(() => { const imgs=[...document.querySelectorAll('.tutorial-gallery img')]; return imgs.length >= 2 && imgs.every((img) => img.naturalWidth > 0) })()"), 'sheet gallery')
  check('Lokšņu metāla galerijā 2 attēli', true)
  await shot('73-pamaciba-lokshnu-metals.png')

  // The four new workflow chapters each show their own localized captures.
  const workflowTopics = ['box-lid', 'curved-bodies', 'sheet-holes', 'hole-placement', 'hole-thread', 'sketch-corners', 'sketch-pattern', 'many-holes']
  const workflowSources = []
  for (const id of workflowTopics) {
    await client.evaluate(`document.querySelector('[data-topic="${id}"]')?.click()`)
    await waitFor(async () => await client.evaluate("(() => { const imgs=[...document.querySelectorAll('.tutorial-gallery img')]; return imgs.length >= 2 && imgs.every((img) => img.naturalWidth > 0) })()"), `gallery ${id}`, 15000)
    workflowSources.push(await client.evaluate("(() => document.querySelector('.tutorial-gallery img')?.getAttribute('src') ?? '')()"))
  }
  check('Jaunajās 8 tēmās ir savi attēli', workflowSources.every((src) => src.includes('loc-lv-')), { workflowTopics, workflowSources: workflowSources.map((src) => src.slice(-40)) })
  await client.evaluate("document.querySelector('[data-topic=\"box-lid\"]')?.click()")
  await sleep(500)
  await shot('81-pamaciba-kaste-ar-vaku.png')
  await client.evaluate("document.querySelector('[data-topic=\"hole-thread\"]')?.click()")
  await sleep(600)
  await shot('82-pamaciba-vitne-caurumos.png')
  await client.evaluate("document.querySelector('[data-topic=\"many-holes\"]')?.click()")
  await sleep(700)
  await shot('87-pamaciba-daudz-caurumu.png')

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(400)
  const exitCode = await exitChild(child, 8000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  log('FAIL', String(error))
  try { if (client) await shot('99-pamaciba-error.png') } catch { /* ignore */ }
  killApp(port)
  process.exit(1)
}


