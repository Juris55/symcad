import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

/**
 * The four chapters that describe hinges, the per-hole shapes, the three head
 * styles and the per-hole angle.
 *
 * `capture` photographs the hole dialog in each of the eight languages (these
 * files have to exist before the next build, so Vite bundles them), and
 * `verify` opens the manual in every language and checks that the chapters,
 * their steps and their screenshots are localised.
 */
const mode = process.argv[2] === 'verify' ? 'verify' : 'capture'
const basePort = Number(process.argv[3] ?? 9530)
const assets = join(root, 'assets', 'tutorial')
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(assets, { recursive: true })
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const TOPICS = ['hinge-types', 'hole-shapes', 'hole-heads', 'hole-angle']

const run = async (client, file, dir = assets) => {
  await sleep(450)
  const image = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
}

const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (client, selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickIndex = (client, selector, index) => client.evaluate(`(() => {
  const hit = document.querySelectorAll(${JSON.stringify(selector)})[${index}]
  if (!hit) return false
  hit.click()
  return true
})()`)

const setLanguage = async (client, lang) => {
  await client.evaluate(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(lang)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(900)
}

const openTutorial = async (client) => {
  if (!(await click(client, '[data-action="nav-tutorial"]'))) throw new Error('no tutorial button')
  await waitFor(() => exists(client, '.tutorial-center'), 'tutorial centre', 15000)
  await sleep(700)
}

const readTopic = async (client, id) => {
  if (!(await click(client, `[data-topic="${id}"]`))) throw new Error(`no topic ${id}`)
  await sleep(700)
  return JSON.parse(await client.evaluate(`(() => {
    const page = document.querySelector('.tutorial-page')
    const images = [...page.querySelectorAll('.tutorial-shot img')].map((img) => ({ src: img.getAttribute('src') || '', ok: img.complete && img.naturalWidth > 0 }))
    const steps = [...page.querySelectorAll('.tutorial-steps li p')].map((el) => (el.innerText || '').trim())
    return JSON.stringify({
      title: (page.querySelector('h2')?.innerText || '').trim(),
      detail: (page.querySelector('.tutorial-insight p')?.innerText || '').trim(),
      summary: (page.querySelector('.tutorial-page-head p')?.innerText || '').trim(),
      steps,
      images,
    })
  })()`))
}

const openWorkspace = async (client) => {
  await click(client, '.tutorial-close')
  await sleep(500)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace', 30000)
  await sleep(900)
}

const openHoleDialog = async (client) => {
  await click(client, '[data-tab="solid"]')
  await sleep(400)
  if (!(await click(client, '[data-command="hole"]'))) throw new Error('no hole command')
  await waitFor(() => exists(client, '.solid-feature-layer'), 'hole dialog', 15000)
  await sleep(700)
  // The dialog opens on the placement tab; the shapes live on the hole tab.
  await client.evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.solid-feature-layer .solid-tabs button')]
    const tab = tabs[1]
    tab?.click()
    return Boolean(tab)
  })()`)
  await sleep(700)
}

const capture = async (client, lang) => {
  await openWorkspace(client)
  if (!(await click(client, '[data-command="primitiveBox"]'))) {
    await click(client, '[data-tab="solid"]')
    await sleep(400)
    await click(client, '[data-command="primitiveBox"]')
  }
  await waitFor(() => exists(client, '.part-builder-modal'), 'part builder', 15000)
  await sleep(600)
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.part-builder-modal button')].find((el) => /Izveidot|Create|Создать|Erstellen|Створити|Sukurti|Loo|Жасау/i.test(el.innerText || ''))
    button?.click()
    return Boolean(button)
  })()`)
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box created', 30000)
  await sleep(1500)

  await openHoleDialog(client)

  // A hexagon bore with its own width, height and angle.
  const shapes = await client.evaluate('document.querySelectorAll(".solid-hole-shape .solid-shape-segment button").length')
  if (Number(shapes) !== 8) throw new Error(`expected 8 shape buttons, saw ${shapes}`)
  await clickIndex(client, '.solid-hole-shape .solid-shape-segment button', 6)
  await sleep(700)
  if (!(await exists(client, '.solid-hole-shape-sizes input'))) throw new Error('shape sizes missing on the shape tab')
  await run(client, `loc-${lang}-hole-shapes.png`)

  // A countersunk head on the same bore.
  await client.evaluate(`(() => {
    const segment = [...document.querySelectorAll('.solid-feature-layer .solid-feature-segment')].find((el) => !el.classList.contains('solid-shape-segment'))
    const button = segment?.querySelectorAll('button')[2]
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(800)
  await run(client, `loc-${lang}-hole-heads.png`)

  // Two angles on the shape tab: the outline spin and the bore tilt. Fill
  // both so the chapter shows exactly where they live.
  const setShapeField = (field, value) => client.evaluate(`(() => {
    const input = document.querySelector('.solid-hole-shape-sizes [data-field="${field}"] input')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await clickIndex(client, '.solid-hole-shape .solid-shape-segment button', 0)
  await sleep(700)
  if (!(await setShapeField('holeRotation', '30'))) throw new Error('a round hole shows no rotation field')
  if (!(await setShapeField('holeTilt', '45'))) throw new Error('the tilt field is missing')
  if (!(await setShapeField('holeTiltDir', '30'))) throw new Error('the tilt direction field is missing')
  await sleep(1000)
  await run(client, `loc-${lang}-hole-angle.png`)

  // Three bores at different tilts, all in one Apply: 20°, 45° and 70°. The
  // openings on the top face lengthen with the angle, which is exactly what
  // the chapter has to show.
  await clickIndex(client, '.solid-hole-shape .solid-shape-segment button', 0)
  await sleep(500)
  await client.evaluate(`(() => {
    const segment = [...document.querySelectorAll('.solid-feature-layer .solid-feature-segment')].find((el) => !el.classList.contains('solid-shape-segment'))
    segment?.querySelectorAll('button')[0]?.click()
    return true
  })()`)
  await sleep(300)
  const setOffsetX = (value) => client.evaluate(`(() => {
    const input = document.querySelector('.solid-feature-layer input[data-field="offsetX"]')
    if (!input) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  for (const [index, hole] of [{ tilt: '20', x: '-24' }, { tilt: '45', x: '0' }, { tilt: '70', x: '24' }].entries()) {
    // Add the row first: a change made with no row selected describes the next
    // hole, while a selected row is edited live — so the tilt must follow the
    // "+ New hole" click, not precede it.
    await client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[0]?.click(); return true })()`)
    await sleep(300)
    if (!(await click(client, '[data-action="new-hole"]'))) throw new Error(`no new-hole button on pass ${index}`)
    await sleep(400)
    await client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[1]?.click(); return true })()`)
    await sleep(300)
    await setShapeField('holeTilt', hole.tilt)
    await setShapeField('holeTiltDir', '0')
    await sleep(300)
    await client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[0]?.click(); return true })()`)
    await sleep(300)
    if (!(await setOffsetX(hole.x))) throw new Error(`no offset field on pass ${index}`)
    await sleep(300)
  }
  await sleep(400)
  if (!(await click(client, '.solid-feature-foot .sf-btn.accent'))) throw new Error('no apply button')
  await waitFor(async () => !(await exists(client, '.solid-feature-layer')), 'tilt holes applied', 240000)
  await sleep(2500)
  // Reopen on the placement tab: the rows carry the stored slants while the
  // three openings stay visible in the viewport.
  await openHoleDialog(client)
  await client.evaluate(`(() => { document.querySelectorAll('.solid-feature-layer .solid-tabs button')[0]?.click(); return true })()`)
  await sleep(900)
  await run(client, `loc-${lang}-hole-tilt.png`)
  log('captured', lang, 'angles')
}

const verify = async (client, lang, baseline) => {
  await openTutorial(client)
  const titles = []
  for (const id of TOPICS) {
    const topic = await readTopic(client, id)
    if (!topic.title) throw new Error(`${lang}/${id}: empty title`)
    if (topic.detail.length < 120) throw new Error(`${lang}/${id}: detail is only ${topic.detail.length} characters`)
    if (!topic.summary) throw new Error(`${lang}/${id}: no summary`)
    if (topic.steps.length < 3) throw new Error(`${lang}/${id}: only ${topic.steps.length} steps`)
    if (!topic.images.length) throw new Error(`${lang}/${id}: no screenshot`)
    for (const image of topic.images) {
      if (!image.ok) throw new Error(`${lang}/${id}: broken screenshot ${image.src}`)
    }
    const own = topic.images.find((image) => image.src.includes(`loc-${lang}-`))
    if (!own) throw new Error(`${lang}/${id}: no screenshot in ${lang}`)
    titles.push(topic.title)
    if (id === 'hole-shapes') {
      await run(client, `0177-${lang}-pamaciba-caurumu-formas.png`, shotsDir)
    }
    if (id === 'hole-angle') {
      await run(client, `0181-${lang}-pamaciba-cauruma-lenka.png`, shotsDir)
    }
  }
  // English runs first, so any later language still showing its title is
  // missing a translation.
  if (lang === 'en') TOPICS.forEach((id, index) => { baseline[id] = titles[index] })
  else TOPICS.forEach((id, index) => {
    if (titles[index] === baseline[id]) throw new Error(`${lang}/${id}: title is still English (“${titles[index]}”)`)
  })
  log('verified', lang, JSON.stringify({ titles }))
}

const baseline = {}
let failures = 0
// English is verified first so the other seven can be compared against it.
const ORDER = mode === 'verify' ? ['en', ...LANGS.filter((code) => code !== 'en')] : LANGS
for (let index = 0; index < ORDER.length; index += 1) {
  const lang = ORDER[index]
  let child
  try {
    const one = await launch(basePort + index, `${mode}-${lang}`)
    child = one.child
    const client = one.client
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready', 30000)
    await sleep(1000)
    await setLanguage(client, lang)
    if (mode === 'capture') {
      await capture(client, lang)
    } else {
      await verify(client, lang, baseline)
    }
    await exitChild(child, 0)
    child = undefined
  } catch (error) {
    failures += 1
    log('FAIL', lang, String(error))
    if (child) await exitChild(child, 1)
  }
}

log(mode, failures ? `${failures} language(s) failed` : 'all eight languages ok')
process.exit(failures ? 1 : 0)
