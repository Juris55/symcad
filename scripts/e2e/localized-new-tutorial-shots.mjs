/**
 * Localized screenshots for the new 0.13.76 tutorial steps:
 * Rib, Pipe, Inspect, URDF export, construction geometry setting and the
 * many-edge fillet preview. Captures the real app UI in each interface language:
 *   node scripts/e2e/localized-new-tutorial-shots.mjs [lv en ...]
 */
import { writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { log, root } from './lib.mjs'
import { startHarness } from './harness.mjs'

const finalDir = join(root, 'assets', 'tutorial')
const dir = join(root, '.tmp', 'new-tutorial-shots')
mkdirSync(finalDir, { recursive: true })
mkdirSync(dir, { recursive: true })
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const SETTER = `function setVal(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  if (el instanceof HTMLSelectElement) {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, value)
  } else {
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
  }
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}`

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
const count = (selector) => ev(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const shot = async (language, key) => {
  await sleep(450)
  const result = await harness.client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-new-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `new-${key}.png`), buffer)
  log(language, 'shot', `new-${key}`, `${buffer.length} bytes`)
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

const openBuilder = async (command = 'primitiveBox') => {
  await click('[data-tab="solid"]')
  await sleep(250)
  await click(`[data-command="${command}"]`)
  await waitFor(() => exists('.part-builder-modal'), 'part builder')
  await sleep(350)
}
const closeBuilder = async () => {
  await ev(`(() => {
    const dialog = document.querySelector('.part-builder-modal')
    const button = dialog?.querySelector('header button')
    button?.click()
    return Boolean(button)
  })()`)
  await waitFor(async () => !(await exists('.part-builder-modal')), 'builder closed')
  await sleep(350)
}
const createKind = async (kind) => {
  await openBuilder(kind === 'box' ? 'primitiveBox' : kind)
  if (kind !== 'box') {
    await click(`.pb-nav-item[data-kind="${kind}"]`)
    await sleep(350)
  }
  await click('.part-builder-modal [data-command="pbCreate"]')
  await waitFor(async () => !(await exists('.part-builder-modal')), `part ${kind}`, 30000)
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
    if (!harness) harness = await startHarness({ prefix: 'new-tutorial-shots', windowSize: '1600,1000', readyTimeoutMs: 90000 })
    await resetToStart(language)

    // 1. Rib and Pipe in the part builder.
    await openBuilder('primitiveBox')
    await click('.pb-nav-item[data-kind="rib"]')
    await sleep(450)
    await shot(language, 'rib')
    await click('.pb-nav-item[data-kind="pipe"]')
    await sleep(450)
    await shot(language, 'pipe')
    await closeBuilder()

    // Two bodies for the Inspect comparison; the box stays selected for the fillet shot.
    await createKind('cylinder')
    await createKind('box')
    await click('[data-tab="tools"]')
    await sleep(150)
    await click('[data-command="fitView"]')
    await sleep(700)

    // 2. Inspect tab with mass, draft, surfaces and comparison.
    await click('[data-command="advancedTools"]')
    await waitFor(() => exists('[role="dialog"] [data-tab-key="inspect"]'), 'advanced dialog')
    await click('[role="dialog"] [data-tab-key="inspect"]')
    await waitFor(() => exists('[data-insp-metrics]'), 'inspect metrics', 20000)
    await sleep(700)
    await ev(`(() => {
      ${SETTER}
      const select = document.querySelector('[data-insp-compare]')
      if (!select) return false
      const option = [...select.options].find((entry) => entry.value)
      if (!option) return false
      setVal(select, option.value)
      return true
    })()`)
    await waitFor(() => exists('[data-insp-compare-result]'), 'inspect comparison', 15000)
    await sleep(700)
    await shot(language, 'inspect')

    // 3. Exchange tab: URDF export.
    await click('[role="dialog"] [data-tab-key="exchange"]')
    await sleep(450)
    await shot(language, 'urdf')
    await closeDialog('[role="dialog"]')
    await waitFor(async () => !(await exists('[role="dialog"]')), 'advanced closed')
    await sleep(350)

    // 4. Settings: construction geometry visibility.
    await click('.avatar-button')
    await waitFor(() => exists('.settings-modal'), 'settings dialog')
    await sleep(350)
    await click('.settings-modal [data-section="geometry"]')
    await sleep(500)
    await ev(`(() => {
      const cards = [...document.querySelectorAll('.settings-content .su-card')]
      cards[cards.length - 1]?.scrollIntoView({ block: 'end' })
      return cards.length
    })()`)
    await sleep(400)
    await shot(language, 'construction')
    await click('.settings-modal > header > button')
    await waitFor(async () => !(await exists('.settings-modal')), 'settings closed')
    await sleep(450)

    // 5. Fillet with many edges: paused preview and the Preview button.
    await click('[data-tab="solid"]')
    await sleep(250)
    await click('[data-command="fillet"]')
    await waitFor(() => exists('.solid-feature-layer'), 'fillet open', 20000)
    await sleep(900)
    const picked = await ev(`(() => {
      const buttons = [...document.querySelectorAll('.solid-feature-edge-picks button')]
      const total = document.querySelectorAll('.solid-feature-edge').length
      const all = buttons.find((node) => node.textContent.includes('· ' + total))
      all?.click()
      return { total, clicked: Boolean(all), buttons: buttons.map((node) => node.textContent.trim()) }
    })()`)
    await sleep(800)
    if (!(await exists('[data-edge-preview-hint]'))) {
      const total = await count('.solid-feature-edge')
      for (let edge = 1; edge <= total; edge += 1) {
        await click(`.solid-feature-edge:nth-child(${edge})`)
        await sleep(40)
      }
    }
    const selectedEdges = await count('.solid-feature-edge.on')
    if (selectedEdges <= 6) throw new Error('edges not selected: ' + JSON.stringify({ picked, selectedEdges }))
    await waitFor(() => exists('[data-edge-preview-hint]'), 'preview hint', 15000)
    await sleep(700)
    await shot(language, 'edge-preview')
    await closeDialog('.solid-feature-layer')
    await sleep(300)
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
