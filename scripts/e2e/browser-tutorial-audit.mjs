// Browser audit of the First tutorial and the Reference drawing chapter in the
// Vite app-harness. Checks all 8 languages: start screen, both chapters, every
// step, every gallery image and the image zoom.
//
//   node scripts/e2e/browser-tutorial-audit.mjs
//   SYMCAD_AUDIT_LANGUAGES=lv,en node scripts/e2e/browser-tutorial-audit.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { log } from './lib.mjs'
import { startHarness } from './harness.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const LANGUAGES = (process.env.SYMCAD_AUDIT_LANGUAGES ?? ALL_LANGUAGES.join(',')).split(',').filter(Boolean)
const EXPECTED = {
  'first-steps': { steps: 43, images: 30 },
  'whats-new-01376': { steps: 16, images: 10 },
  'new-01376': { steps: 6, images: 6 },
  'whats-new': { steps: 24, images: 15 },
  'reference-drawing': { steps: 7, images: 5 },
}
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.(?!json\b|stl\b|step\b|stp\b|obj\b|ply\b|glb\b|gltf\b|dxf\b|svg\b|png\b|jpg\b|jpeg\b|webp\b|pdf\b|gcode\b|nc\b|symcad\b|bak\b|zip\b|exe\b|apk\b|dmg\b)[a-z0-9_]+\b/i
const MOJIBAKE = /Ã.|Â.|Ð.|Ñ.{0,2}Ð|â€|ï¿½|\uFFFD/
const BROKEN = /\b(?:undefined|NaN)\b/
const LATVIAN_ONLY = /[āēģīķļņ]/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|Canvas2D|print|ERR_BLOCKED|net::ERR/i

const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 300)}`}`)
}
const js = (value) => JSON.stringify(value)
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try {
      last = await test()
      if (last) return last
    } catch (error) { last = String(error?.message ?? error) }
    await sleep(150)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}
let client
const ev = (expr) => client.evaluate(expr)
const exists = (selector) => ev(`Boolean(document.querySelector(${js(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${js(selector)}); el?.click(); return Boolean(el) })()`)
const readErrors = async () => (await ev('(window.__errors || []).slice()')).filter((message) => !NOISE.test(message))

const closeTutorial = async () => {
  await click('.tutorial-close')
  await waitFor(async () => !(await exists('.tutorial-center')), 'tutorial closed', 5000)
}
const openStart = async () => {
  if (await exists('.start-screen')) return true
  if (await exists('.tutorial-center')) await closeTutorial()
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(160)
  await ev("document.querySelector('[data-action=\"open-start\"]')?.click()")
  return waitFor(() => exists('.start-screen'), 'start screen', 6000)
}
const setLanguage = async (language) => {
  await openStart()
  const changed = await ev(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${js(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  check(changed, `${language}: start language selector exists`)
  await sleep(450)
}

const auditTopic = async (language, topicId) => {
  const expected = EXPECTED[topicId]
  const found = await waitFor(() => exists(`.tutorial-nav-item[data-topic="${topicId}"]`), `${topicId} nav item`, 6000)
  check(found, `${language}/${topicId}: topic link exists`)
  await click(`.tutorial-nav-item[data-topic="${topicId}"]`)
  await sleep(350)
  check(await exists('.tutorial-page'), `${language}/${topicId}: topic page opens`)

  const info = await ev(`(() => {
    const page = document.querySelector('.tutorial-page')
    if (!page) return null
    const steps = [...page.querySelectorAll('.tutorial-steps li')].map((li) => (li.innerText || '').trim())
    const images = [...page.querySelectorAll('.tutorial-shot img')].map((img) => ({
      src: img.getAttribute('src') || '',
      alt: img.alt || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }))
    return {
      title: page.querySelector('h2')?.innerText?.trim() || '',
      summary: page.querySelector('.tutorial-page-head p')?.innerText?.trim() || '',
      detail: page.querySelector('.tutorial-insight p')?.innerText?.trim() || '',
      steps,
      images,
      pageText: page.innerText || '',
      bodyText: document.querySelector('.tutorial-center')?.innerText || '',
    }
  })()`)
  check(Boolean(info), `${language}/${topicId}: page content readable`)
  if (!info) return

  check(info.title.length > 1, `${language}/${topicId}: title rendered`, info.title)
  check(info.steps.length === expected.steps, `${language}/${topicId}: step count ${expected.steps}`, info.steps.length)
  info.steps.forEach((step, index) => {
    if (step.length < 10) check(false, `${language}/${topicId}: step ${index + 1} is empty`, step)
  })
  check(info.steps.every((step) => step.length >= 10), `${language}/${topicId}: all ${expected.steps} steps have text`)
  check(new Set(info.steps).size === info.steps.length, `${language}/${topicId}: steps are distinct`)

  check(info.images.length === expected.images, `${language}/${topicId}: image count ${expected.images}`, info.images.length)
  await waitFor(() => ev(`(() => {
    const imgs = [...document.querySelectorAll('.tutorial-page .tutorial-shot img')]
    return imgs.length >= ${expected.images} && imgs.every((img) => img.complete)
  })()`), `${topicId} images loaded`, 15000).catch(() => {})
  const imageInfo = await ev(`(() => [...document.querySelectorAll('.tutorial-page .tutorial-shot img')].map((img) => ({
    src: img.getAttribute('src') || '', alt: img.getAttribute('alt') || '', complete: img.complete, w: img.naturalWidth, h: img.naturalHeight,
    label: img.closest('figure')?.querySelector('figcaption')?.innerText?.trim() || '',
  })))()`)
  check(imageInfo.length === expected.images, `${language}/${topicId}: gallery shows ${expected.images} images`, imageInfo.length)
  const brokenImages = imageInfo.filter((img) => !img.complete || img.w < 10 || img.h < 10)
  check(brokenImages.length === 0, `${language}/${topicId}: all images loaded without errors`, brokenImages)
  check(new Set(imageInfo.map((img) => img.src)).size === imageInfo.length, `${language}/${topicId}: gallery images are unique`)
  check(imageInfo.every((img) => img.src.length > 0), `${language}/${topicId}: every image has a source`)
  check(imageInfo.every((img) => img.alt.trim().length > 1 && !RAW_KEY.test(img.alt)), `${language}/${topicId}: every image has a localized description`, imageInfo.filter((img) => !img.alt.trim()).length)

  for (const [label, value] of [['raw key', (info.bodyText.match(RAW_KEY) ?? [])[0]], ['broken value', (info.bodyText.match(BROKEN) ?? [])[0]], ['mojibake', (info.bodyText.match(MOJIBAKE) ?? [])[0]], ['Latvian-only letters', language === 'lv' ? undefined : (info.bodyText.replace(/Latviešu/g, '').match(LATVIAN_ONLY) ?? [])[0]]]) {
    check(!value, `${language}/${topicId}: no ${label}`, value)
  }

  // Image zoom opens and closes.
  await click('.tutorial-page .tutorial-shot-open')
  const zoomed = await waitFor(() => exists('.tutorial-lightbox img'), `${topicId} zoom`, 4000).catch(() => false)
  check(zoomed, `${language}/${topicId}: image zoom opens`)
  if (zoomed) {
    const zoomLoad = await waitFor(() => ev(`(() => { const img = document.querySelector('.tutorial-lightbox img'); return Boolean(img && img.complete && img.naturalWidth > 10) })()`), `${topicId} zoom image`, 8000).catch(() => false)
    check(zoomLoad, `${language}/${topicId}: zoom image loads`)
    await ev("document.querySelector('.tutorial-lightbox button')?.click()")
    await waitFor(async () => !(await exists('.tutorial-lightbox')), `${topicId} zoom closed`, 4000).catch(() => {})
    check(!(await exists('.tutorial-lightbox')), `${language}/${topicId}: image zoom closes`)
  }
}

const runLanguage = async (language) => {
  const before = failures.length
  log(`=== language ${language} ===`)
  try {
    await setLanguage(language)
    const opened = await click('.start-card[data-action="card-tutorial"]')
    check(opened, `${language}: tutorial card exists`)
    await waitFor(() => exists('.tutorial-center'), `${language} tutorial open`, 6000)
    check(await exists('.tutorial-center'), `${language}: tutorial opens from the start screen`)
    for (const topicId of Object.keys(EXPECTED)) await auditTopic(language, topicId)
    const keyboard = await ev(`(() => {
      const center = document.querySelector('.tutorial-center')
      if (!center) return null
      const focusable = [...center.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null)
      if (!focusable.length) return { count: 0 }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      last.focus()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
      const forward = document.activeElement === first
      first.focus()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }))
      const backward = document.activeElement === last
      return { count: focusable.length, forward, backward, inside: center.contains(document.activeElement) }
    })()`)
    check(keyboard?.forward, `${language}: Tab wraps inside the tutorial`)
    check(keyboard?.backward, `${language}: Shift+Tab wraps inside the tutorial`)
    check(keyboard?.inside, `${language}: keyboard focus stays in the tutorial`)
    await ev("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))")
    const escaped = await waitFor(async () => !(await exists('.tutorial-center')), `${language} escape close`, 4000).catch(() => false)
    check(escaped, `${language}: Escape closes the tutorial`)
    if (!escaped) await closeTutorial()
    const errors = await readErrors()
    check(errors.length === 0, `${language}: no console errors`, errors.slice(0, 4))
  } catch (error) {
    check(false, `${language}: audit crashed`, String(error?.stack ?? error).slice(0, 800))
  }
  log(`language ${language} done: ${failures.length - before} failures`)
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-tutorial-audit', windowSize: '1600,1000', readyTimeoutMs: 60000 })
  client = harness.client
  for (const language of LANGUAGES) await runLanguage(language)

  // Narrow phone layout: the dialog fits the viewport with no sideways scroll.
  if (LANGUAGES.includes('lv')) {
    await setLanguage('lv')
    await click('.start-card[data-action="card-tutorial"]')
    await waitFor(() => exists('.tutorial-center'), 'mobile tutorial open', 6000)
    await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
    await sleep(400)
    const mobile = await ev(`(() => {
      const center = document.querySelector('.tutorial-center')
      const nav = document.querySelector('.tutorial-nav')
      const page = document.querySelector('.tutorial-page')
      if (!center || !nav || !page) return null
      const rect = center.getBoundingClientRect()
      const navRect = nav.getBoundingClientRect()
      const pageRect = page.getBoundingClientRect()
      return {
        innerWidth: window.innerWidth, innerHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        navWidth: navRect.width, navHeight: navRect.height,
        pageWidth: pageRect.width, pageHeight: pageRect.height,
        width: center.clientWidth, height: center.clientHeight,
        rootOverflow: getComputedStyle(document.documentElement).overflow,
        centerScrollWidth: center.scrollWidth, centerClientWidth: center.clientWidth,
        pageScrollWidth: page.scrollWidth, pageClientWidth: page.clientWidth,
      }
    })()`)
    check(Boolean(mobile), 'mobile: tutorial layout readable')
    if (mobile) {
      check(mobile.innerWidth <= 390, 'mobile: viewport is 390 px wide', mobile)
      check(mobile.rootOverflow === 'hidden', 'mobile: background scroll is locked', mobile.rootOverflow)
      check(mobile.centerScrollWidth <= mobile.centerClientWidth + 1, 'mobile: dialog has no horizontal overflow', mobile)
      check(mobile.pageScrollWidth <= mobile.pageClientWidth + 1, 'mobile: page has no horizontal overflow', mobile)
      check(mobile.left >= -1 && mobile.right <= mobile.innerWidth + 1, 'mobile: dialog fits viewport width', mobile)
      check(mobile.top >= -1 && mobile.bottom <= mobile.innerHeight + 1, 'mobile: dialog fits viewport height', mobile)
      check(mobile.navWidth > 100 && mobile.pageWidth > 200, 'mobile: navigation and page are visible', mobile)
    }
    await click('.tutorial-nav-item[data-topic="first-steps"]')
    await sleep(250)
    check((await ev("document.querySelectorAll('.tutorial-steps li').length")) === 43, 'mobile: First tutorial steps are visible')
    await client.send('Emulation.clearDeviceMetricsOverride')
    if (await exists('.tutorial-center')) await closeTutorial()
  }
} catch (error) {
  check(false, 'browser audit failed to start', String(error?.stack ?? error).slice(0, 1000))
} finally {
  harness?.close()
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
if (failures.length) log('failures', failures.slice(0, 30).join(' | '))
process.exit(failures.length ? 1 : 0)
