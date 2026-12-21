// Broad browser audit of SymCad in the Vite app-harness.
//
//   node scripts/e2e/browser-app-audit.mjs 9333 lv en
//   node scripts/e2e/browser-app-audit.mjs 9333 lv en ru de uk lt et kk --text-only
//
// Checks the start screen, every ribbon tab and command, every settings
// section and its controls, persisted settings and text quality in the
// selected interface languages.
import { writeFileSync } from 'node:fs'
import { connect } from './cdp.mjs'

const PORT = Number(process.argv[2] ?? 9333)
const args = process.argv.slice(3)
const TEXT_ONLY = args.includes('--text-only')
const LANGUAGES = args.filter((arg) => !arg.startsWith('--'))
if (!LANGUAGES.length) LANGUAGES.push('lv', 'en')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const client = await connect(PORT)
const ev = (code) => client.evaluate(code)
const log = (...parts) => console.log(...parts)

const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.(?!json\b|stl\b|step\b|stp\b|obj\b|ply\b|glb\b|gltf\b|dxf\b|svg\b|png\b|jpg\b|jpeg\b|webp\b|pdf\b|gcode\b|nc\b|symcad\b|bak\b|zip\b|exe\b|apk\b|dmg\b)[a-z0-9_]+\b/i
const BROKEN = /\b(?:undefined|NaN|null)\b/
const MOJIBAKE = /Ã.|Â.|Ð.|Ñ.{0,2}Ð|â€|ï¿½|\uFFFD/
const UPCOMING = /drīzumā|coming soon|скоро|demnächst|незабаром|netrukus|varsti|жақында/i
// Letters Latvian has but Lithuanian/Estonian do not (Lithuanian uses š, ž, č, ū).
const LATVIAN_ONLY = /[āēģīķļņ]/i
const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource/i

const failures = []
const issues = []
const summary = []
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 400)}`}`)
  return ok
}
const textQuality = (text, language, where) => {
  const found = []
  if (RAW_KEY.test(text)) found.push(`raw key ${(text.match(RAW_KEY) ?? [])[0]}`)
  if (BROKEN.test(text)) found.push(`broken word ${(text.match(BROKEN) ?? [])[0]}`)
  if (MOJIBAKE.test(text)) found.push('mojibake')
  // Language pickers legitimately show the endonym "Latviešu" in every UI language.
  if (language !== 'lv' && LATVIAN_ONLY.test(text.replace(/Latviešu/g, ''))) found.push(`Latvian-only letter in ${language}`)
  if (found.length) issues.push(`${language}/${where}: ${found.join(', ')}`)
  return found.length === 0
}

const waitFor = async (test, timeout = 20000) => {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    try { if (await test()) return true } catch { /* page reloading */ }
    await sleep(200)
  }
  return false
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const bodyText = () => ev('document.body.innerText || ""')

const installErrors = () => ev(`(() => {
  window.__appAuditErrors = []
  const push = (value) => {
    const text = String(value).replace(/\\s+/g, ' ').slice(0, 300)
    if (!${NOISE}.test(text)) window.__appAuditErrors.push(text)
  }
  if (!window.__appAuditHooked) {
    window.__appAuditHooked = true
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
  }
  return true
})()`)
const readErrors = () => ev('window.__appAuditErrors ?? []')

const setLanguage = async (language) => {
  await ev(`(() => {
    try {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
    } catch { /* replaced below */ }
    localStorage.setItem('symcad-language', ${JSON.stringify(language)})
    window.__auditReloadMarker = true
    return true
  })()`)
  await ev('location.reload()')
  await sleep(500)
  await waitFor(async () => (await bodyText()).length > 200 && !(await ev('window.__auditReloadMarker === true')), 60000)
  await installErrors()
  await sleep(600)
}

const openStart = async () => {
  if (await exists('.start-screen')) return true
  await ev("document.querySelector('[data-action=\"menu\"]')?.click()")
  await sleep(180)
  await ev("document.querySelector('[data-action=\"open-start\"]')?.click()")
  return waitFor(() => exists('.start-screen'), 5000)
}

// Switch language through the real start-screen picker, without a reload.
const switchLanguageLive = async (language) => {
  await dismiss()
  await openStart()
  await ev(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(450)
}

async function dismiss() {
  await ev(`(() => {
    const esc = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })
    window.dispatchEvent(esc)
    for (const selector of [
      '.settings-modal > header button',
      '.part-builder-modal header button',
      '.library-modal header button',
      '.shortcuts-modal header button',
      '.ai-modal header button',
      '.modal-backdrop > .modal > header button',
      '.sketch-head-actions button:last-child',
    ]) {
      document.querySelector(selector)?.click()
    }
    const cancel = [...document.querySelectorAll('.solid-feature-foot .sf-btn, .modal-backdrop button')]
      .find((button) => /cancel|atcelt|отмена|abbrechen|скасувати|atšaukti|loobu|бас тарту/i.test(button.innerText || ''))
    cancel?.click()
    return true
  })()`)
  await sleep(120)
  // Toggle-style commands keep active state; turn them off again.
  await ev(`(() => {
    for (const button of document.querySelectorAll('.su-commandbar-button.active')) {
      const key = button.dataset.command
      if (!key) continue
      if (['importMesh', 'importMeshInsert', 'insertExisting', 'exportStl', 'exportObj', 'exportPly', 'exportGlb', 'dxfLabel', 'reference', 'deleteMesh', 'clearAll'].includes(key)) continue
      button.click()
    }
    return true
  })()`)
  await sleep(100)
}

async function auditText(label, language, selector = 'body') {
  const text = await ev(`(() => (document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''))()`)
  const ok = textQuality(text, language, label)
  check(text.trim().length > 0, `${language}/${label} has text`, { length: text.length })
  return { label, ok, length: text.length }
}

async function auditStart(language) {
  const info = await ev(`(() => {
    const screen = document.querySelector('.start-screen')
    const languageSelect = document.querySelector('.start-nav-language select')
    return {
      screen: Boolean(screen),
      text: screen?.innerText ?? '',
      cards: [...document.querySelectorAll('.start-card')].length,
      examples: [...document.querySelectorAll('.start-example')].length,
      actions: [...document.querySelectorAll('.start-screen [data-action]')].map((el) => el.dataset.action),
      languages: languageSelect ? [...languageSelect.options].map((option) => option.value) : [],
      selected: languageSelect?.value ?? null,
      clipped: [...document.querySelectorAll('.start-screen button, .start-screen h1, .start-screen h2')]
        .filter((el) => el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0).length,
    }
  })()`)
  check(info.screen, `${language}: start screen visible`)
  check(info.cards >= 9, `${language}: start screen has all cards`, info.cards)
  check(info.examples >= 3, `${language}: start screen has examples`, info.examples)
  check(info.languages.length === 8, `${language}: start screen language list has 8 languages`, info.languages)
  check(info.selected === language, `${language}: start screen language selected`, info.selected)
  textQuality(info.text, language, 'start')

  // Every start card / nav item must have a visible label.
  const unlabeled = await ev(`(() => [...document.querySelectorAll('.start-screen button')]
    .filter((b) => !(b.innerText || '').trim() && !(b.getAttribute('aria-label') || '').trim())
    .map((b) => b.dataset.action || b.className))()`)
  check(unlabeled.length === 0, `${language}: start buttons have labels`, unlabeled)

  // Dialogs reachable from the start screen: library, shortcuts, settings.
  const trials = [
    ['library', '.start-card[data-action="card-library"]', '.library-modal'],
    ['shortcuts', '.start-card[data-action="card-shortcuts"]', '.shortcuts-modal'],
    ['settings', '.start-card[data-action="card-settings"]', '.settings-modal'],
  ]
  for (const [name, button, modal] of trials) {
    if (TEXT_ONLY && name !== 'settings') continue
    await click(button)
    const opened = await waitFor(() => exists(modal), 6000)
    check(opened, `${language}: start ${name} opens`)
    if (!opened) continue
    await sleep(250)
    await auditText(`start-${name}`, language, modal)
    await dismiss()
    await waitFor(async () => !(await exists(modal)), 4000)
    check(!(await exists(modal)), `${language}: start ${name} closes`)
    if (!(await exists('.start-screen'))) {
      await ev("document.querySelector('.start-back')?.click()")
      await sleep(300)
      // Closing the settings dialog opened from the start screen lands in the
      // workspace; open the start screen again through the menu, without a reload.
      if (!(await exists('.start-screen'))) {
        await openStart()
      }
    }
  }
  // Example card opens the part builder and workspace.
  if (!TEXT_ONLY) {
    const example = ev(`document.querySelector('.start-example')?.click()`)
    await example
    await sleep(700)
    await auditText('start-example-builder', language)
    await dismiss()
    await sleep(300)
  }
  // Return to the start screen for the workspace test (without a slow reload).
  await dismiss()
  await openStart()
  await waitFor(() => exists('.start-card.primary'), 5000)
  const entered = await click('.start-card.primary')
  check(entered, `${language}: new part card exists`)
  await waitFor(async () => !(await exists('.start-screen')) && (await exists('.workspace-tab[data-tab]')), 8000)
  check(!(await exists('.start-screen')) && (await exists('.workspace-tab[data-tab]')), `${language}: workspace opens`)
  await sleep(500)
}

async function auditRibbon(language) {
  const tabs = await ev("(() => [...document.querySelectorAll('.workspace-tab[data-tab]')].map((b) => b.dataset.tab))()")
  check(tabs.length >= 8, `${language}: ribbon has 8 tabs`, tabs)
  const seen = new Set()
  const skipped = new Set([
    'importMesh', 'importMeshInsert', 'insertExisting', 'exportStl', 'exportObj', 'exportPly', 'exportGlb',
    'dxfLabel', 'reference', 'deleteMesh', 'clearAll', 'library', 'addToLibrary', 'save', 'open', 'newDesign',
  ])
  let clicked = 0
  for (const tab of tabs) {
    await ev(`document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click()`)
    await sleep(180)
    await auditText(`tab-${tab}`, language, '.ribbon')
    const commands = await ev(`(() => [...document.querySelectorAll('.su-commandbar-button[data-command]')].map((b) => ({
      key: b.dataset.command,
      label: (b.getAttribute('aria-label') || b.title || b.innerText || '').trim(),
    })))()`)
    check(commands.length > 0, `${language}/${tab}: commands present`)
    const badLabels = commands.filter((command) => !command.label || RAW_KEY.test(command.label) || BROKEN.test(command.label))
    check(badLabels.length === 0, `${language}/${tab}: command labels valid`, badLabels.slice(0, 5))
    if (TEXT_ONLY) continue
    for (const command of commands) {
      if (!command.key || seen.has(command.key)) continue
      seen.add(command.key)
      if (skipped.has(command.key)) continue
      await dismiss()
      await ev(`document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click()`)
      await sleep(70)
      const ok = await ev(`(() => { const el = document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(command.key)}]'); el?.click(); return Boolean(el) })()`)
      if (!ok) { issues.push(`${language}/${tab}/${command.key}: button vanished`); continue }
      clicked += 1
      await sleep(160)
      const toast = await ev("document.querySelector('.toast-message')?.innerText?.trim() ?? ''")
      if (UPCOMING.test(toast)) issues.push(`${language}/${tab}/${command.key}: coming soon (${toast.slice(0, 80)})`)
      if (RAW_KEY.test(toast) || BROKEN.test(toast) || MOJIBAKE.test(toast)) issues.push(`${language}/${tab}/${command.key}: bad toast ${toast.slice(0, 100)}`)
      const modalText = await ev(`(() => {
        const modal = document.querySelector('.modal-backdrop, .settings-modal, .part-builder-modal')
        return modal ? (modal.innerText || '') : ''
      })()`)
      if (modalText) {
        if (RAW_KEY.test(modalText) || BROKEN.test(modalText) || MOJIBAKE.test(modalText)) issues.push(`${language}/${tab}/${command.key}: bad modal text`)
        if (language !== 'lv' && LATVIAN_ONLY.test(modalText)) issues.push(`${language}/${tab}/${command.key}: Latvian-only letters in modal`)
      }
      await dismiss()
      if (await exists('.modal-backdrop') && !(await exists('.sketch-canvas'))) {
        issues.push(`${language}/${tab}/${command.key}: modal stuck open`)
      }
    }
  }
  log(`${language}: clicked ${clicked} ribbon commands across ${tabs.length} tabs`)
  await dismiss()
}

const CONTROL_SKIP = /valoda|language|язык|sprache|kalba|keel|тіл|мова/i

async function auditSettings(language) {
  if (await exists('.start-screen')) await click('.start-back')
  await sleep(200)
  await click('.avatar-button')
  const opened = await waitFor(() => exists('.settings-modal'), 6000)
  check(opened, `${language}: settings opens from workspace`)
  if (!opened) return
  await sleep(350)
  const navIds = await ev("(() => [...document.querySelectorAll('.settings-nav button[data-section]')].map((b) => b.dataset.section))()")
  check(navIds.length >= 13, `${language}: settings has every section`, navIds.length)

  // Search field filters sections and explains empty results.
  if (!TEXT_ONLY) {
    const search = await ev(`(() => {
      const input = document.querySelector('.settings-nav input')
      if (!input) return null
      const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      set.call(input, 'zzzz-no-section')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    if (search) {
      await sleep(180)
      const empty = await ev("document.querySelector('.su-nav-empty')?.innerText ?? ''")
      check(empty.trim().length > 0, `${language}: settings search empty message`, empty)
      if (empty) textQuality(empty, language, 'settings-search-empty')
      await ev(`(() => {
        const input = document.querySelector('.settings-nav input')
        if (!input) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(input, '')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`)
      await sleep(150)
    }
  }

  for (const id of navIds) {
    await ev(`document.querySelector('.settings-nav button[data-section=${JSON.stringify(id)}]')?.click()`)
    await sleep(260)
    const info = await ev(`(() => {
      const modal = document.querySelector('.settings-modal')
      const content = modal?.querySelector('.settings-content')
      const text = content?.innerText ?? ''
      return { text, rows: content?.querySelectorAll('.su-row').length ?? 0, cards: content?.querySelectorAll('.su-card').length ?? 0 }
    })()`)
    check(info.text.length > 60, `${language}/settings-${id}: content visible`, info.text.length)
    textQuality(info.text, language, `settings-${id}`)
    if (TEXT_ONLY) continue

    // Switches: click, verify aria-checked flips, click back.
    const switchLabels = await ev(`(() => [...document.querySelectorAll('.settings-content [role=switch]')]
      .map((el) => el.getAttribute('aria-label') || ''))()`)
    for (const label of switchLabels.filter(Boolean)) {
      const before = await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        if (!el) return null
        const state = el.getAttribute('aria-checked')
        el.click()
        return state
      })()`)
      if (before === null) continue
      await sleep(140)
      const after = await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        return el?.getAttribute('aria-checked') ?? null
      })()`)
      if (after === null || after === before) issues.push(`${language}/settings-${id}: switch "${label}" did not toggle (${before} -> ${after})`)
      await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        el?.click()
        return true
      })()`)
      await sleep(100)
    }

    // Segmented controls: click an unselected option, verify pressed, restore.
    const segmented = await ev(`(() => [...document.querySelectorAll('.settings-content .su-segmented')].map((group) => ({
      label: group.getAttribute('aria-label') || '',
      values: [...group.querySelectorAll('button')].map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') === 'true' })),
    })))()`)
    for (const group of segmented) {
      if (!group.label || CONTROL_SKIP.test(group.label)) continue
      const target = group.values.find((item) => !item.pressed)
      if (!target) continue
      await ev(`(() => {
        const group = [...document.querySelectorAll('.settings-content .su-segmented')].find((el) => (el.getAttribute('aria-label') || '') === ${JSON.stringify(group.label)})
        group?.querySelector('button[data-value=${JSON.stringify(target.value)}]')?.click()
        return true
      })()`)
      await sleep(150)
      const pressed = await ev(`(() => {
        const group = [...document.querySelectorAll('.settings-content .su-segmented')].find((el) => (el.getAttribute('aria-label') || '') === ${JSON.stringify(group.label)})
        return group?.querySelector('button[data-value=${JSON.stringify(target.value)}]')?.getAttribute('aria-pressed')
      })()`)
      if (pressed !== 'true') issues.push(`${language}/settings-${id}: segmented "${group.label}" did not select ${target.value}`)
      await ev(`(() => {
        const group = [...document.querySelectorAll('.settings-content .su-segmented')].find((el) => (el.getAttribute('aria-label') || '') === ${JSON.stringify(group.label)})
        group?.querySelector('button[data-value=${JSON.stringify(group.values.find((item) => item.pressed)?.value ?? '')}]')?.click()
        return true
      })()`)
      await sleep(120)
    }

    // Selects: change value, verify applied, restore.
    const selects = await ev(`(() => [...document.querySelectorAll('.settings-content select.su-select')].map((el) => ({
      label: el.getAttribute('aria-label') || '', value: el.value, options: [...el.options].map((o) => o.value),
    })))()`)
    for (const select of selects) {
      if (!select.label || CONTROL_SKIP.test(select.label)) continue
      const next = select.options.find((value) => value !== select.value)
      if (!next) continue
      await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(next)})
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(170)
      const after = await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        return el?.value ?? null
      })()`)
      if (after !== next) issues.push(`${language}/settings-${id}: select "${select.label}" did not apply ${next} (now ${after})`)
      await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(select.value)})
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(100)
    }

    // Number inputs and sliders: change, verify applied, restore.
    const numbers = await ev(`(() => [...document.querySelectorAll('.settings-content input[type=number], .settings-content input[type=range]')].map((el) => ({
      type: el.type, label: el.getAttribute('aria-label') || '', value: el.value, min: el.min, max: el.max,
    })))()`)
    for (const input of numbers) {
      if (!input.label || !Number.isFinite(Number(input.value))) continue
      const current = Number(input.value)
      const min = input.min !== undefined && input.min !== '' ? Number(input.min) : current - 1
      const max = input.max !== undefined && input.max !== '' ? Number(input.max) : current + 1
      const next = current > (min + max) / 2 ? Math.max(min, (current + min) / 2) : Math.min(max, (current + max) / 2)
      if (!Number.isFinite(next) || next === current) continue
      await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content input[type=number], .settings-content input[type=range]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(input.label)} && item.type === ${JSON.stringify(input.type)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(String(next))})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        el.dispatchEvent(new Event('blur', { bubbles: true }))
        return true
      })()`)
      await sleep(140)
      const after = await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content input[type=number], .settings-content input[type=range]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(input.label)} && item.type === ${JSON.stringify(input.type)})
        return el?.value ?? null
      })()`)
      if (after === null || Number(after) === current) issues.push(`${language}/settings-${id}: ${input.type} "${input.label}" did not change (${current} -> ${after})`)
      await ev(`(() => {
        const el = [...document.querySelectorAll('.settings-content input[type=number], .settings-content input[type=range]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(input.label)} && item.type === ${JSON.stringify(input.type)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(input.value)})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(90)
    }

    // Text fields in AI/report settings: edit, verify change, restore.
    if (id === 'ai') {
      const textFields = await ev(`(() => [...document.querySelectorAll('.settings-content input.su-text')].map((el) => ({
        label: el.getAttribute('aria-label') || '', value: el.value,
      })))()`)
      for (const field of textFields.filter((item) => item.label && !CONTROL_SKIP.test(item.label))) {
        await ev(`(() => {
          const el = [...document.querySelectorAll('.settings-content input.su-text')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(field.label)})
          if (!el) return false
          const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
          set.call(el, 'audit-value')
          el.dispatchEvent(new Event('input', { bubbles: true }))
          return true
        })()`)
        await sleep(120)
        const after = await ev(`(() => {
          const el = [...document.querySelectorAll('.settings-content input.su-text')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(field.label)})
          return el?.value ?? null
        })()`)
        if (after !== 'audit-value') issues.push(`${language}/settings-ai: text "${field.label}" did not accept input (${after})`)
        await ev(`(() => {
          const el = [...document.querySelectorAll('.settings-content input.su-text')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(field.label)})
          if (!el) return false
          const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
          set.call(el, ${JSON.stringify(field.value)})
          el.dispatchEvent(new Event('input', { bubbles: true }))
          return true
        })()`)
        await sleep(80)
      }
    }
    summary.push({ language, section: id, rows: info.rows, cards: info.cards })
  }

  // Persistence through reload: theme toggle via UI.
  if (!TEXT_ONLY) {
    await ev("document.querySelector('.settings-nav button[data-section=\"appearance\"]')?.click()")
    await sleep(250)
    const initialTheme = await ev('document.documentElement.dataset.theme || null')
    const target = initialTheme === 'light' ? 'dark' : 'light'
    await ev(`(() => {
      const group = [...document.querySelectorAll('.settings-content .su-segmented')].find((el) => /theme|tēma|тема|design|farbschema|thema|teema|tema|тақырып/i.test(el.getAttribute('aria-label') || ''))
      group?.querySelector('button[data-value=${JSON.stringify(target)}]')?.click()
      return true
    })()`)
    await sleep(350)
    const applied = await ev('document.documentElement.dataset.theme || null')
    check(applied === target, `${language}: theme applies immediately`, { initialTheme, applied, target })
    const storedBefore = await ev("(() => { try { return JSON.parse(localStorage.getItem('symcad-settings') || '{}').state?.theme ?? null } catch { return null } })()")
    await ev('window.__auditReloadMarker = true; true')
    await client.send('Page.reload', { ignoreCache: false })
    await sleep(800)
    await waitFor(async () => (await bodyText()).length > 200 && !(await ev('window.__auditReloadMarker === true')), 60000)
    await sleep(1000)
    await installErrors()
    const persisted = await ev('document.documentElement.dataset.theme || null')
    const storedAfter = await ev("(() => { try { return JSON.parse(localStorage.getItem('symcad-settings') || '{}').state?.theme ?? null } catch { return null } })()")
    check(persisted === target, `${language}: theme persists after reload`, { target, persisted, storedBefore, storedAfter })
    // Restore original theme through the store's UI path after entering workspace.
    if (await exists('.start-screen')) { await click('.start-card.primary'); await sleep(500) }
    await click('.avatar-button')
    await waitFor(() => exists('.settings-modal'), 5000)
    await ev("document.querySelector('.settings-nav button[data-section=\"appearance\"]')?.click()")
    await sleep(200)
    await ev(`(() => {
      const group = [...document.querySelectorAll('.settings-content .su-segmented')].find((el) => /theme|tēma|тема|design|farbschema|thema|teema|tema|тақырып/i.test(el.getAttribute('aria-label') || ''))
      group?.querySelector('button[data-value=${JSON.stringify(initialTheme === 'light' ? 'light' : 'dark')}]')?.click()
      return true
    })()`)
    await sleep(250)
  }

  await dismiss()
  if (await exists('.settings-modal')) {
    await ev("document.querySelector('.settings-modal footer button')?.click()")
    await sleep(250)
  }
  check(!(await exists('.settings-modal')), `${language}: settings closes`)
  await sleep(250)
}

try {
  await installErrors()
  for (const language of LANGUAGES) {
    log(`=== ${language} ===`)
    if (TEXT_ONLY) await switchLanguageLive(language)
    else await setLanguage(language)
    await auditStart(language)
    await auditRibbon(language)
    if (!TEXT_ONLY) await auditSettings(language)
    const errors = await readErrors()
    if (errors.length) issues.push(`${language}: renderer errors: ${errors.slice(0, 5).join(' | ')}`)
  }
  writeFileSync('.tmp/browser-app-audit.json', JSON.stringify({ languages: LANGUAGES, textOnly: TEXT_ONLY, failures, issues, summary }, null, 1), 'utf8')
  log('SUMMARY', JSON.stringify({ languages: LANGUAGES.length, textOnly: TEXT_ONLY, failures: failures.length, issues: issues.length }))
  if (failures.length) log('FAILURES', JSON.stringify(failures.slice(0, 30), null, 1))
  if (issues.length) log('ISSUES', JSON.stringify(issues.slice(0, 60), null, 1))
  log(failures.length || issues.length ? 'BROWSER APP AUDIT FAIL' : 'BROWSER APP AUDIT OK')
  client.close()
  process.exit(failures.length || issues.length ? 1 : 0)
} catch (error) {
  log('FAIL harness error', String(error?.stack ?? error))
  try { log('body', (await bodyText()).slice(-500)) } catch { /* ignore */ }
  client.close()
  process.exit(1)
}
