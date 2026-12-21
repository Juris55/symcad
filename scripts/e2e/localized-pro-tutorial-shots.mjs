/**
 * Localized screenshots for the 0.13.76 professional-feature tutorial chapters.
 * Captures the real app UI in each of the eight interface languages:
 *   node scripts/e2e/localized-pro-tutorial-shots.mjs [lv en ...]
 */
import { writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { log, root } from './lib.mjs'
import { startHarness } from './harness.mjs'

const finalDir = join(root, 'assets', 'tutorial')
// Write to a temp folder first: adding files to assets/tutorial reloads the
// Vite app-harness through the tutorial image glob and would reset the UI.
const dir = join(root, '.tmp', 'pro-tutorial-shots')
mkdirSync(finalDir, { recursive: true })
mkdirSync(dir, { recursive: true })
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const SAMPLES = {
  profile: { lv: 'Portatīvais', en: 'Laptop', ru: 'Ноутбук', de: 'Laptop', uk: 'Ноутбук', lt: 'Nešiojamasis', et: 'Sülearvuti', kk: 'Ноутбук' },
  material: { lv: 'Sarkans eloksēts', en: 'Anodised red', ru: 'Красный анодированный', de: 'Rot eloxiert', uk: 'Червоний анодований', lt: 'Raudonas anoduotas', et: 'Punane anodeeritud', kk: 'Қызыл анодталған' },
  view: { lv: 'Priekšpuses detaļa', en: 'Front detail', ru: 'Деталь спереди', de: 'Frontdetail', uk: 'Деталь спереду', lt: 'Priekinė detalė', et: 'Esidetail', kk: 'Алдыңғы бөлшек' },
  description: { lv: 'Parametriska plāksne', en: 'Parametric plate', ru: 'Параметрическая пластина', de: 'Parametrische Platte', uk: 'Параметрична пластина', lt: 'Parametrinė plokštė', et: 'Parameetriline plaat', kk: 'Параметрлік пластина' },
}

const SETTER = `function setVal(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}`

let harness
const ev = (expr) => harness.ev(expr)
const waitFor = async (fn, label, timeout = 20000) => {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    try { if (await fn()) return true } catch { /* retry */ }
    await sleep(180)
  }
  throw new Error(`timeout: ${label}`)
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const shot = async (language, key) => {
  await sleep(450)
  const result = await harness.client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-pro-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `pro-${key}.png`), buffer)
  log(language, 'shot', `pro-${key}`, `${buffer.length} bytes`)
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

const createBox = async () => {
  await click('[data-action="tree-part-builder"]')
  await waitFor(() => exists('.part-builder-modal'), 'part builder')
  await sleep(350)
  await click('.part-builder-modal [data-command="pbCreate"]')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'part created', 25000)
  await sleep(700)
}

const closeDialog = async (selector = '[role="dialog"]') => {
  await ev(`(() => {
    const dialog = document.querySelector(${JSON.stringify(selector)})
    const button = dialog?.querySelector('header button')
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(350)
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  try {
    if (!harness) harness = await startHarness({ prefix: 'pro-tutorial-shots', windowSize: '1600,1000', readyTimeoutMs: 90000 })
    await resetToStart(language)

    // 1. Equation curve panel in the sketch (the tree offers Create Sketch before a body exists).
    await click('[data-action="tree-create-sketch"]')
    await waitFor(() => exists('.sketch-pad'), 'sketch pad')
    await sleep(500)
    await click('[data-sketch-equation-toggle]')
    await sleep(350)
    await click('[data-equation-insert]')
    await sleep(550)
    await shot(language, 'equation')

    // 2. AutoTrace picture visibility panel in the sketch.
    await click('[data-sketch-equation-toggle]')
    await sleep(250)
    const loaded = await ev(`(async () => {
      const input = document.querySelector('[data-sketch-picture-input]')
      if (!input) return false
      const response = await fetch('/assets/tutorial/start.png')
      if (!response.ok) return 'fetch-' + response.status
      const blob = await response.blob()
      const file = new File([blob], 'reference.png', { type: 'image/png' })
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (loaded !== true) throw new Error('picture load failed: ' + JSON.stringify(loaded))
    await waitFor(() => exists('[data-sketch-picture-image]'), 'picture loaded')
    await sleep(600)
    await shot(language, 'autotrace')
    await ev("document.querySelector('.sketch-head-actions button:last-child')?.click()")
    await waitFor(async () => !(await exists('.sketch-pad')), 'sketch closed')
    await sleep(500)

    await createBox()

    // 3. Measurements and mass in Properties.
    await ev(`(() => {
      const el = document.querySelector('[data-material-select]')
      if (!el) return false
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(el, 'steel')
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(450)
    await ev("document.querySelector('[data-quick-measure]')?.scrollIntoView({ block: 'center' })")
    await sleep(350)
    await shot(language, 'measure')

    // 2. Named parameters, parameter sweep and variant comparison.
    await click('[data-tab="tools"]')
    await sleep(300)
    await click('[data-command="advancedTools"]')
    await waitFor(() => exists('[role="dialog"] [data-tab-key="parameters"]'), 'advanced dialog')
    await click('[role="dialog"] [data-tab-key="parameters"]')
    await sleep(350)
    const addParam = async (name, expression) => ev(`(() => {
      ${SETTER}
      const nameInput = document.querySelector('[data-param-name]')
      const exprInput = document.querySelector('[data-param-expression]')
      if (!nameInput || !exprInput) return false
      setVal(nameInput, ${JSON.stringify(name)})
      setVal(exprInput, ${JSON.stringify(expression)})
      document.querySelector('[data-param-add]')?.click()
      return true
    })()`)
    await addParam('width', '120')
    await sleep(250)
    await addParam('height', 'width / 3')
    await sleep(450)
    await shot(language, 'parameters')

    // 3. Named views.
    await click('[role="dialog"] [data-tab-key="views"]')
    await sleep(350)
    await ev(`(() => {
      ${SETTER}
      const input = document.querySelector('[data-view-name]')
      if (!input) return false
      setVal(input, ${JSON.stringify(SAMPLES.view[language])})
      return true
    })()`)
    await sleep(200)
    await click('[data-view-save]')
    await sleep(500)
    await shot(language, 'views')
    await closeDialog()
    await sleep(250)

    // 4. Rebindable keyboard shortcuts.
    await ev("document.querySelectorAll('.titlebar-right .launch-button')[3]?.click()")
    await waitFor(() => exists('.shortcuts-modal'), 'shortcuts dialog')
    await sleep(450)
    await shot(language, 'shortcuts')
    await click('.shortcuts-modal > header > button')
    await waitFor(async () => !(await exists('.shortcuts-modal')), 'shortcuts closed')
    await sleep(350)

    // 5. Settings: View (FOV, colour vision, scale bar, angles, section axis, navigation presets).
    await click('.avatar-button')
    await waitFor(() => exists('.settings-modal'), 'settings dialog')
    await sleep(350)
    await click('.settings-modal [data-section="view"]')
    await sleep(450)
    await ev(`(() => {
      const cards = [...document.querySelectorAll('.settings-content .su-card')]
      cards[1]?.scrollIntoView({ block: 'start' })
      return cards.length
    })()`)
    await sleep(300)
    await shot(language, 'settings-view')

    // 6. Settings profiles.
    await click('.settings-modal [data-section="general"]')
    await sleep(450)
    await ev(`(() => {
      ${SETTER}
      const card = [...document.querySelectorAll('.settings-content .su-card')].pop()
      card?.scrollIntoView({ block: 'end' })
      const input = card?.querySelector('.su-text')
      if (input) setVal(input, ${JSON.stringify(SAMPLES.profile[language])})
      return Boolean(input)
    })()`)
    await sleep(250)
    await ev("document.querySelector('.settings-content .su-card:last-child .su-button.su-accent')?.click()")
    await sleep(450)
    await ev("document.querySelector('.settings-content .su-card:last-child')?.scrollIntoView({ block: 'end' })")
    await sleep(250)
    await shot(language, 'profiles')

    // 7. Local material library.
    await click('.settings-modal [data-section="appearance"]')
    await sleep(500)
    await ev(`(() => {
      ${SETTER}
      const card = [...document.querySelectorAll('.settings-content .su-card')].pop()
      card?.scrollIntoView({ block: 'end' })
      const input = card?.querySelector('.su-text')
      if (input) setVal(input, ${JSON.stringify(SAMPLES.material[language])})
      return Boolean(input)
    })()`)
    await sleep(250)
    await ev("document.querySelector('.settings-content .su-card:last-child .su-button.su-accent')?.click()")
    await sleep(450)
    await ev("document.querySelector('.settings-content .su-card:last-child')?.scrollIntoView({ block: 'end' })")
    await sleep(250)
    await shot(language, 'materials')

    // 8. Design properties and export file-name template.
    await click('.settings-modal [data-section="files"]')
    await sleep(500)
    await ev(`(() => {
      ${SETTER}
      const content = document.querySelector('.settings-content')
      if (content) content.scrollTop = 0
      const inputs = [...document.querySelectorAll('.settings-content .su-text')]
      const values = ['SC-01376', 'B', 'SymCad', 'SymCad', ${JSON.stringify(SAMPLES.description[language])}, 'GPL-3.0']
      inputs.slice(0, 6).forEach((input, index) => setVal(input, values[index] ?? ''))
      if (inputs[6]) setVal(inputs[6], '{part_number}_rev{revision}')
      return inputs.length
    })()`)
    await sleep(500)
    await shot(language, 'docprops')
    await click('.settings-modal > header > button')
    await waitFor(async () => !(await exists('.settings-modal')), 'settings closed')
    await sleep(450)
    log(language, 'done')
  } catch (error) {
    log('FAIL', language, String(error?.stack || error))
    process.exitCode = 1
    try { await ev('window.location.reload()') } catch { /* ignore */ }
  }
}

harness?.close()
// Copy the finished captures into the bundled tutorial assets.
for (const name of readdirSync(dir)) {
  if (name.endsWith('.png')) copyFileSync(join(dir, name), join(finalDir, name))
}
process.exit(process.exitCode ?? 0)
