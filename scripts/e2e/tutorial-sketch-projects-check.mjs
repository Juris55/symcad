// Browser check for the two sketch-first tutorial chapters (box with lid and
// universal handle) in every supported language. Run:
// node scripts/e2e/tutorial-sketch-projects-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const TOPICS = [
  { id: 'box-from-sketches', steps: 6, shots: 4 },
  { id: 'universal-handle', steps: 6, shots: 4 },
]
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.[a-z0-9_]+/i
const BROKEN = /\b(?:undefined|NaN)\b/
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource/i
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 300))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const setLanguage = async (client, language) => {
  await client.evaluate(`(() => {
    try {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
    } catch { /* ignore */ }
    localStorage.setItem('symcad-language', ${JSON.stringify(language)})
    return true
  })()`)
  await client.evaluate('location.reload()')
  await sleep(600)
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, `reload ${language}`)
  await sleep(700)
}

const enterWorkspace = async (client) => {
  await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('.start-screen'))")), 'workspace')
  await sleep(500)
}

const openTutorial = async (client) => {
  const clicked = await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('button')].find((el) => el.querySelector('svg.lucide-book-open, .lucide-book-open'))
    if (!button) return false
    button.click()
    return true
  })()`)
  if (!clicked) throw new Error('tutorial button not found')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('.tutorial-center'))"), 'tutorial open')
  await sleep(400)
}

const readTopic = async (client, id) => await client.evaluate(`(() => {
  const nav = document.querySelector(${JSON.stringify(`.tutorial-nav-item[data-topic="${id}"]`)})
  if (!nav) return { missing: true }
  nav.click()
  return new Promise((resolve) => setTimeout(() => {
    const page = document.querySelector('.tutorial-page')
    if (!page) return resolve({ missing: true })
    const images = [...page.querySelectorAll('.tutorial-gallery img')]
    resolve({
      title: page.querySelector('h2')?.innerText || '',
      summary: page.querySelector('.tutorial-page-head p')?.innerText || '',
      insight: page.querySelector('.tutorial-insight p')?.innerText || '',
      steps: [...page.querySelectorAll('.tutorial-steps li p')].map((el) => el.innerText),
      shots: images.length,
      loaded: images.every((img) => img.complete && img.naturalWidth > 0),
      text: page.innerText,
    })
  }, 250))
})()`)

const installErrorCapture = async (client) => {
  await client.evaluate(`(() => {
    window.__tutorialErrors = []
    const push = (value) => window.__tutorialErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)
}
const readErrors = async (client) => (await client.evaluate('(window.__tutorialErrors || []).slice()')).filter((message) => !NOISE.test(message))

let harness
try {
  harness = await startHarness({ prefix: 'symcad-tutorial-sketch-projects' })
  const { client } = harness
  await setLanguage(client, 'lv')
  await installErrorCapture(client)
  const titles = {}

  for (const language of LANGUAGES) {
    if (language !== 'lv') {
      await setLanguage(client, language)
      await installErrorCapture(client)
    }
    await enterWorkspace(client)
    await openTutorial(client)
    for (const topic of TOPICS) {
      const data = await readTopic(client, topic.id)
      const label = `${language}: ${topic.id}`
      if (data.missing) {
        check(false, `${label} topic exists in the tutorial nav`)
        continue
      }
      titles[`${language}:${topic.id}`] = data.title
      check(data.title.length > 4 && !RAW_KEY.test(data.title) && !BROKEN.test(data.title), `${label} localized title`, data.title)
      check(data.summary.length > 40 && !RAW_KEY.test(data.summary) && !BROKEN.test(data.summary), `${label} localized summary`, data.summary.slice(0, 80))
      check(data.insight.length > 200 && !RAW_KEY.test(data.insight) && !BROKEN.test(data.insight), `${label} detailed insight`, data.insight.slice(0, 80))
      check(data.steps.length === topic.steps, `${label} has ${topic.steps} steps`, data.steps.length)
      check(data.steps.every((step) => step.length > 30 && !step.includes('{{') && !RAW_KEY.test(step) && !BROKEN.test(step)), `${label} every step is readable`, data.steps.map((step) => step.slice(0, 30)))
      check(data.shots === topic.shots && data.loaded, `${label} has ${topic.shots} loaded screenshots`, { shots: data.shots, loaded: data.loaded })
      check(!RAW_KEY.test(data.text) && !BROKEN.test(data.text), `${label} no raw keys or broken values`, (data.text.match(RAW_KEY) || data.text.match(BROKEN) || [''])[0])
    }
    const errors = await readErrors(client)
    check(errors.length === 0, `${language}: no console errors`, errors)
    await client.evaluate("(() => { document.querySelector('.tutorial-close')?.click(); return true })()")
    await sleep(250)
  }

  // Translations must actually differ between languages (no untranslated copy).
  for (const topic of TOPICS) {
    const distinct = new Set(LANGUAGES.map((language) => titles[`${language}:${topic.id}`]))
    check(distinct.size === LANGUAGES.length, `${topic.id}: title translated in all 8 languages`, [...distinct])
  }
} catch (error) {
  failures.push(String(error?.stack ?? error))
  log('ERROR', String(error?.stack ?? error))
} finally {
  try { harness?.close() } catch { /* ignore */ }
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
for (const failure of failures.slice(0, 20)) log('  - ' + failure)
process.exit(failures.length ? 1 : 0)
