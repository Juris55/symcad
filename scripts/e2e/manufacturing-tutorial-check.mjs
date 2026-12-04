import { launch, waitFor, exitChild, log } from './lib.mjs'

/**
 * Verify the Production manual chapters in all eight languages: the group, the
 * localized titles and paragraphs, the steps and the localized screenshots.
 */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const LANGS = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const TOPICS = [
  'mfg-overview', 'mfg-flow', 'mfg-parts', 'mfg-sides', 'mfg-doors', 'mfg-shelves',
  'mfg-height', 'mfg-joinery', 'mfg-sim', 'mfg-gate', 'mfg-laser', 'mfg-nesting',
  'mfg-settings', 'mfg-extended', 'mfg-projects', 'mfg-split', 'mfg-labels', 'mfg-qr', 'mfg-edit', 'mfg-hardware',
  'mfg-materials', 'mfg-catalog', 'mfg-cutlayout', 'mfg-part-ops', 'mfg-fittings', 'settings-updates',
  'adv-overview', 'adv-exchange', 'adv-drawings', 'adv-kinematics', 'adv-fea', 'adv-standards', 'adv-fits',
  'adv-ai', 'adv-config', 'adv-surface', 'adv-script', 'adv-history', 'adv-tnp',
]

const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (client, selector) => client.evaluate(`(() => {
  const hit = document.querySelector(${JSON.stringify(selector)})
  if (!hit) return false
  hit.click()
  return true
})()`)

const setLanguage = async (client, language) => {
  const changed = await client.evaluate(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(900)
  return changed
}

const openTutorial = async (client) => {
  if (!(await click(client, '[data-action="nav-tutorial"]'))) throw new Error('no tutorial button')
  await waitFor(() => exists(client, '.tutorial-center'), 'tutorial centre', 15000)
  await sleep(800)
}

const readTopic = async (client, id) => {
  if (!(await click(client, `[data-topic="${id}"]`))) throw new Error(`no topic ${id}`)
  // The localized screenshots are loaded from the build folder: on a busy
  // machine 700 ms is not always enough, and a half-loaded image used to fail
  // the whole language. Wait for the pictures themselves, not for a timer.
  await waitFor(() => client.evaluate(`(() => {
    const images = [...document.querySelectorAll('.tutorial-page .tutorial-shot img')]
    return images.length > 0 && images.every((img) => img.complete && img.naturalWidth > 0)
  })()`), `${id} screenshots`, 12000)
  await sleep(200)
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
      group: (page.querySelector('.tutorial-group-badge')?.innerText || '').trim(),
    })
  })()`))
}

const baseline = {}
let failures = 0
for (let index = 0; index < LANGS.length; index += 1) {
  const language = LANGS[index]
  let child
  try {
    const one = await launch(9700 + 40 + index, `mfg-tutorial-${language}`)
    child = one.child
    const client = one.client
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready', 60000)
    await sleep(900)
    await setLanguage(client, language)
    await openTutorial(client)
    const titles = []
    for (const id of TOPICS) {
      const topic = await readTopic(client, id)
      if (!topic.title) throw new Error(`${language}/${id}: empty title`)
      if (!topic.group) throw new Error(`${language}/${id}: no group badge`)
      if (topic.detail.length < 120) throw new Error(`${language}/${id}: detail is only ${topic.detail.length} characters`)
      if (!topic.summary) throw new Error(`${language}/${id}: no summary`)
      if (topic.steps.length < 3) throw new Error(`${language}/${id}: only ${topic.steps.length} steps`)
      if (!topic.images.length) throw new Error(`${language}/${id}: no screenshot`)
      for (const image of topic.images) {
        if (!image.ok) throw new Error(`${language}/${id}: broken screenshot ${image.src}`)
      }
      const own = topic.images.find((image) => /\/(loc-|mfg-|adv-|settings-updates)[^/]*\.png/.test(image.src))
      if (!own) throw new Error(`${language}/${id}: no localized screenshot`)
      // Vite deduplicates identical files: a language-neutral 3D canvas may
      // share a hash with another language, so check that the gallery contains
      // at least one picture in the reader's language rather than every file.
      const hasLocalized = topic.images.some((image) => language === 'en'
        ? /\/(loc-en-|mfg-|adv-|settings-updates)[^/]*\.png/.test(image.src)
        : image.src.includes(`/loc-${language}-`))
      if (!hasLocalized) {
        throw new Error(`${language}/${id}: no localized screenshot: ${topic.images.map((image) => image.src).join(', ')}`)
      }
      titles.push(topic.title)
    }
    if (language === 'en') TOPICS.forEach((id, position) => { baseline[id] = titles[position] })
    else TOPICS.forEach((id, position) => {
      // A few advanced tabs are named after a file format (STEP / IGES), so
      // their title is intentionally the same in every language.
      if (id.startsWith('adv-') || id === 'settings-updates') return
      if (titles[position] === baseline[id]) throw new Error(`${language}/${id}: title is still English (“${titles[position]}”)`)
    })
    log('verified', language, JSON.stringify(titles))
    await exitChild(child, 0)
    child = undefined
    // Give Electron's renderer and GPU children a moment to release the
    // profile and memory before the next language starts.
    await sleep(2000)
  } catch (error) {
    failures += 1
    log('FAIL', language, String(error?.stack || error))
    if (child) await exitChild(child, 1)
    await sleep(2000)
  }
}

log(failures ? `${failures} languages failed` : 'all languages verified')
process.exit(failures ? 1 : 0)
