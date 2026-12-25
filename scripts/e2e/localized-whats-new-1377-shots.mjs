/**
 * Localized screenshots for the 0.13.77 "What's new" tutorial chapter.
 * Captures the current app UI in all eight interface languages:
 *   browser build start screen, nested assembly tree, tutorial model download,
 *   FEA result, and mesh repair. AutoTrace OCR has its own script:
 *   scripts/e2e/localized-autotrace-ocr-shots.mjs
 *   node scripts/e2e/localized-whats-new-1377-shots.mjs [lv en ...]
 */
import { writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { log, root } from './lib.mjs'
import { startHarness } from './harness.mjs'

const finalDir = join(root, 'assets', 'tutorial')
// Write to a temp folder first: adding files to assets/tutorial reloads the
// Vite app-harness through the tutorial image glob and would reset the UI.
const dir = join(root, '.tmp', 'whats-new-1377-shots')
mkdirSync(finalDir, { recursive: true })
mkdirSync(dir, { recursive: true })
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const DUPLICATE_LABELS = {
  lv: 'Dublēt', ru: 'Дублировать', en: 'Duplicate', de: 'Duplizieren',
  uk: 'Дублювати', lt: 'Dubliuoti', et: 'Klooni', kk: 'Көшірме жасау',
}
const STL = `solid t
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 1 0
endloop
endfacet
endsolid t
`
const STL_BASE64 = Buffer.from(STL).toString('base64')

let harness
const ev = (expr) => harness.ev(expr)
const waitFor = async (fn, label, timeout = 30000) => {
  const deadline = Date.now() + timeout
  let last
  while (Date.now() < deadline) {
    try { last = await fn(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(150)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const shot = async (language, key) => {
  await sleep(350)
  const result = await harness.client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const buffer = Buffer.from(result.data, 'base64')
  writeFileSync(join(dir, `loc-${language}-v77-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `v77-${key}.png`), buffer)
  log(language, 'shot', `v77-${key}`, `${buffer.length} bytes`)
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
  await waitFor(async () => (await ev('document.documentElement.lang')) === language, `language ${language}`)
  await sleep(700)
}

const enterWorkspace = async () => {
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(700)
}

const createBox = async () => {
  await click('[data-tab="solid"]')
  await sleep(250)
  await click('[data-command="primitiveBox"]')
  await waitFor(() => exists('.part-builder-modal'), 'part builder')
  await sleep(350)
  await click('.part-builder-modal [data-command="pbCreate"]')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'box created')
  await sleep(800)
}

const openSubassemblyForm = async () => {
  await click('[data-tab="insert"]')
  await sleep(200)
  await click('[data-command="formSubassembly"]')
  await waitFor(() => exists('[data-assembly-dialog="subassembly"]'), 'subassembly dialog')
}

const applySubassemblyForm = async () => {
  await ev(`document.querySelector('[data-assembly-apply]')?.click()`)
  await waitFor(async () => !(await exists('[data-assembly-dialog]')), 'form applied')
  await sleep(250)
}

const dragTree = async (sourceSelector, targetSelector) => {
  const ok = await ev(`(() => {
    const source = document.querySelector(${JSON.stringify(sourceSelector)})
    const target = document.querySelector(${JSON.stringify(targetSelector)})
    if (!source || !target) return false
    const data = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
    return true
  })()`)
  if (!ok) throw new Error(`drag failed: ${sourceSelector} -> ${targetSelector}`)
  await sleep(350)
}

const captureAssemblyTree = async (language) => {
  await ev(`window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad')`)
  await waitFor(() => exists('[data-assembly-tree] [data-assembly-component]'), 'demo tree')
  await sleep(900)
  const ids = await ev(`[...document.querySelectorAll('[data-assembly-tree] [data-assembly-component]')].map((el) => el.getAttribute('data-assembly-component'))`)
  if (ids.length < 2) throw new Error(`demo has ${ids.length} components`)
  const [firstId, secondId] = ids
  // Duplicate one component so the outer group keeps a direct member while
  // the second group is nested inside it.
  await ev(`document.querySelector('[data-assembly-tree] [data-assembly-component="${firstId}"] .asm-tree-node-btn')?.click()`)
  await sleep(250)
  const duplicateClicked = await ev(`(() => {
    const button = [...document.querySelectorAll('.property-action')].find((entry) => (entry.textContent || '').trim() === ${JSON.stringify(DUPLICATE_LABELS[language])})
    button?.click()
    return Boolean(button)
  })()`)
  if (!duplicateClicked) throw new Error('duplicate action not found')
  await waitFor(async () => (await ev(`document.querySelectorAll('[data-assembly-tree] [data-assembly-component]').length`)) === 3, 'duplicated component')
  await sleep(400)

  // Outer subassembly with the first two components (default localized name).
  await ev(`document.querySelector('[data-assembly-tree] [data-assembly-component="${firstId}"] .asm-tree-node-btn')?.click()`)
  await sleep(200)
  await openSubassemblyForm()
  await ev(`(() => { document.querySelector('[data-sub-part="${secondId}"] input')?.click(); return true })()`)
  await sleep(150)
  await applySubassemblyForm()
  await waitFor(async () => (await ev(`document.querySelectorAll('[data-assembly-tree] [data-subassembly-id]').length`)) === 1, 'outer group')
  const outerId = await ev(`document.querySelector('[data-assembly-tree] [data-subassembly-id]')?.getAttribute('data-subassembly-id')`)

  // Inner subassembly with the first component, then nest it under Outer.
  await ev(`document.querySelector('[data-assembly-tree] [data-assembly-component="${firstId}"] .asm-tree-node-btn')?.click()`)
  await sleep(200)
  await openSubassemblyForm()
  await applySubassemblyForm()
  await waitFor(async () => (await ev(`document.querySelectorAll('[data-assembly-tree] [data-subassembly-id]').length`)) === 2, 'inner group')
  const innerId = await ev(`(() => {
    const rows = [...document.querySelectorAll('[data-assembly-tree] [data-subassembly-id]')]
    return rows.find((row) => row.getAttribute('data-subassembly-id') !== ${JSON.stringify(outerId)})?.getAttribute('data-subassembly-id') || ''
  })()`)
  if (!innerId) throw new Error('inner subassembly id not found')
  await dragTree(`[data-assembly-tree] [data-subassembly-id="${innerId}"] .asm-tree-group-row`, `[data-assembly-tree] [data-subassembly-id="${outerId}"]`)
  await waitFor(() => ev(`Boolean(document.querySelector('[data-assembly-tree] [data-subassembly-id="${innerId}"][data-subassembly-parent="${outerId}"]'))`), 'nested subassembly')
  // Let the subassembly toast fade so the picture shows the tree cleanly.
  await sleep(3200)
  await shot(language, 'assembly-tree')
}

const captureModelDownload = async (language) => {
  await enterWorkspace()
  await ev(`(() => {
    const original = window.symcad
    const overrides = {
      loadTutorialModel: async () => {
        await new Promise((resolve) => setTimeout(resolve, 650))
        return { ok: true, dataBase64: ${JSON.stringify(STL_BASE64)} }
      },
    }
    window.symcad = new Proxy({}, {
      get(_target, property) {
        if (property === 'then') return undefined
        if (Object.prototype.hasOwnProperty.call(overrides, property)) return overrides[property]
        const value = original[property]
        return typeof value === 'function' ? value.bind(original) : value
      },
      set(_target, property, value) { overrides[property] = value; return true },
    })
    return true
  })()`)
  await click('[data-tab="insert"]')
  await sleep(250)
  await click('[data-command="library"]')
  await waitFor(() => exists('[data-preset="truck"] button'), 'library dialog')
  await sleep(300)
  await click('[data-preset="truck"] button')
  await waitFor(async () => {
    const text = await ev(`document.querySelector('[data-truck-load]')?.innerText || ''`)
    return text.includes('3/6')
  }, 'download progress 3/6', 15000)
  await shot(language, 'model-download')
}

const captureFeaAndMesh = async (language) => {
  await enterWorkspace()
  await createBox()
  await click('[data-tab="tools"]')
  await sleep(200)
  await click('[data-command="advancedTools"]')
  await waitFor(() => exists('[data-tab-key="fea"]'), 'advanced dialog')
  await click('[data-tab-key="fea"]')
  await waitFor(() => exists('[data-adv-pane="fea"] button'), 'FEI tab')
  await sleep(300)
  const analysisClicked = await ev(`(() => {
    const pane = document.querySelector('[data-adv-pane="fea"]')
    const button = pane?.querySelector('button')
    if (!button || button.disabled) return false
    button.click()
    return true
  })()`)
  if (!analysisClicked) throw new Error('FEA run button not found')
  await waitFor(() => ev(`(document.querySelector('[data-adv-pane="fea"]')?.innerText || '').includes('MPa')`), 'FEA result', 30000)
  await shot(language, 'fea')

  await ev(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const button = dialog?.querySelector('header button')
    button?.click()
    return Boolean(button)
  })()`)
  await waitFor(async () => !(await exists('[data-tab-key="fea"]')), 'advanced closed')
  await sleep(350)

  await click('[data-tab="mesh"]')
  await sleep(300)
  await ev(`document.querySelector('.tree-mesh .tree-mesh-name')?.click()`)
  await sleep(250)
  await click('[data-command="meshRepair"]')
  await waitFor(async () => {
    const text = await ev(`document.querySelector('.toast-message')?.textContent?.trim() || ''`)
    return text || false
  }, 'mesh repair toast')
  await shot(language, 'mesh')
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  try {
    if (!harness) harness = await startHarness({ prefix: 'whats-new-1377-shots', windowSize: '1600,1000', readyTimeoutMs: 90000 })

    await resetToStart(language)
    await shot(language, 'browser')

    await enterWorkspace()
    await captureAssemblyTree(language)

    await resetToStart(language)
    await captureModelDownload(language)

    await resetToStart(language)
    await captureFeaAndMesh(language)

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
