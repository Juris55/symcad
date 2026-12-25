// Permanent browser i18n check for error and fallback messages.
//
// It opens the real app in headless Chrome and checks these five scenarios in
// all eight interface languages:
//   1. library save error
//   2. problem report errors (rejected, thrown and rate-limited)
//   3. script error details (runtime and body limit with {{max}})
//   4. part builder build error
//   5. manufacturing import default name
//
//   npm run test:browser-i18n-errors
//   SYMCAD_LANGUAGES=lv,en npm run test:browser-i18n-errors
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const ALL_LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const requested = (process.env.SYMCAD_LANGUAGES ?? '').split(',').map((code) => code.trim()).filter(Boolean)
const LANGUAGES = requested.length ? ALL_LANGUAGES.filter((code) => requested.includes(code)) : ALL_LANGUAGES
const RAW_KEY = /\b(?:ui|app|tutorial|ai|start|workspace|ribbon|tool|library|material|reference|param|part|sketch|solid|report|website|advanced|manufacturing|ft|man)\.[a-z0-9_]+\b/i
const failures = []

const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 500))
  if (!ok) failures.push(`${label}${detail === undefined ? '' : `: ${JSON.stringify(detail).slice(0, 240)}`}`)
}
const isClean = (text) => !RAW_KEY.test(text) && !/\{\{[^}]+\}\}/.test(text) && !/\b(?:undefined|NaN|null)\b/.test(text)
const sentence = (text) => `${String(text).trim().replace(/[.!?]+$/, '')}.`

const harness = await startHarness({ prefix: 'symcad-i18n-errors', windowSize: '1600,1000', readyTimeoutMs: 90000 })
const ev = (code) => harness.ev(code)
const waitFor = async (test, label, timeout = 12000) => {
  const deadline = Date.now() + timeout
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(140)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}
const exists = (selector) => ev(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); el?.click(); return Boolean(el) })()`)
const innerText = (selector) => ev(`document.querySelector(${JSON.stringify(selector)})?.innerText ?? ''`)
const normalized = (text) => String(text || '').replace(/\s+/g, ' ').trim()
const setValue = (selector, value, proto = 'HTMLInputElement') => ev(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.${proto}.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const clickButtonText = (scope, label) => ev(`(() => {
  const root = document.querySelector(${JSON.stringify(scope)})
  if (!root) return false
  const button = [...root.querySelectorAll('button')].find((item) => (item.innerText || '').trim() === ${JSON.stringify(label)})
  button?.click()
  return Boolean(button)
})()`)

const setLanguage = async (language) => {
  await ev(`(() => {
    try {
      localStorage.removeItem('symcad-web-library')
      localStorage.removeItem('symcad-library-backup')
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
    } catch { /* the next write replaces a broken store */ }
    localStorage.setItem('symcad-language', ${JSON.stringify(language)})
    return true
  })()`)
  await ev('location.reload()')
  await sleep(600)
  await waitFor(async () => (await ev('document.body.innerText.length')) > 200 && await exists('.start-screen'), `start screen ${language}`, 30000)
  await waitFor(async () => (await ev('document.documentElement.lang')) === language, `language ${language}`, 8000)
  await sleep(350)
}

const enterWorkspace = async () => {
  const clicked = await ev(`(() => { const button = document.querySelector('.start-card.primary'); button?.click(); return Boolean(button) })()`)
  if (!clicked) throw new Error('start card not found')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(350)
}

const openRibbonCommand = async (command) => {
  const tabs = await ev(`[...document.querySelectorAll('.workspace-tab[data-tab]')].map((button) => button.dataset.tab)`)
  for (const tab of tabs) {
    await ev(`document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click()`)
    await sleep(70)
    if (await exists(`.su-commandbar-button[data-command=${JSON.stringify(command)}]`)) {
      await ev(`document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(command)}]')?.click()`)
      return true
    }
  }
  return false
}
const closeTopDialog = async () => {
  await ev(`(() => {
    const pane = document.querySelector('[data-adv-pane], [data-tab-pane]')
    let dialog = pane
    while (dialog && dialog.getAttribute('role') !== 'dialog') dialog = dialog.parentElement
    const button = dialog?.querySelector('header button')
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(220)
}

const installBridge = async () => {
  await ev(`(() => {
    const original = window.symcad
    window.__auditOverrides = {
      isWeb: false,
      saveLibrary: async () => ({ success: false, message: 'QuotaExceededError' }),
      submitProblemReport: async () => ({ ok: false, delivery: 'rejected', detail: 'rejected' }),
    }
    window.symcad = new Proxy({}, {
      get(_target, prop) {
        if (prop === 'then') return undefined
        if (Object.prototype.hasOwnProperty.call(window.__auditOverrides, prop)) return window.__auditOverrides[prop]
        const value = original[prop]
        return typeof value === 'function' ? value.bind(original) : value
      },
      set(_target, prop, value) { window.__auditOverrides[prop] = value; return true },
    })
    return true
  })()`)
}

try {
  for (const language of LANGUAGES) {
    log('=== language', language)
    try {
      await setLanguage(language)
      const expected = await ev(`(async () => {
        const module = await import('/src/renderer/i18n/index.ts')
        const ui = module.mergedResources[${JSON.stringify(language)}].translation.ui
        return {
          librarySaveFailed: ui.library_save_failed,
          reportFailed: ui.report_failed,
          reportRejected: ui.report_reason_rejected,
          reportRate: ui.report_reason_rate,
          reportGeneric: ui.report_error_generic,
          scriptError: ui.adv_script_error,
          scriptMax: ui.adv_script_err_max_bodies,
          scriptRuntime: ui.adv_script_err_runtime,
          partBuilderFailed: ui.pb_build_failed,
          importDefaultName: ui.man_import_default_name,
          importParse: ui.man_import_parse,
          importAdd: ui.man_import_add,
          importAdded: ui.man_import_added,
        }
      })()`)
      await installBridge()
      await enterWorkspace()

      // 1. Library save error: the technical bridge detail must not replace the localized message.
      await click('[data-action="open-library"]')
      await waitFor(() => exists('[data-library-dialog]'), 'library dialog')
      await waitFor(() => exists('[data-library-add-input]'), 'library add input')
      await setValue('[data-library-add-input]', 'Audit category')
      await click('[data-library-add]')
      const libraryError = normalized(await waitFor(async () => {
        const text = normalized(await innerText('.library-status.error'))
        return text ? text : ''
      }, 'library save error', 8000))
      check(libraryError === expected.librarySaveFailed, `${language}: library save error is localized`, { got: libraryError, want: expected.librarySaveFailed })
      check(isClean(libraryError), `${language}: library save error has no raw text`, libraryError)
      await click('[data-library-close]')
      await waitFor(async () => !(await exists('[data-library-dialog]')), 'library closed')

      // 2. Report errors: rejected, thrown and rate-limited paths.
      await click('[data-action="menu"]')
      await sleep(160)
      await ev(`document.querySelector('.quick-menu [data-action="report-problem"]')?.click()`)
      await waitFor(() => exists('[data-report-dialog]'), 'report dialog')
      await setValue('[data-field="happened"]', 'Audit check', 'HTMLTextAreaElement')
      const reportError = async (override, label, reasonKey) => {
        await ev(`window.__auditOverrides.submitProblemReport = ${override}`)
        await waitFor(async () => !(await ev(`Boolean(document.querySelector('[data-report-send]')?.disabled)`)), `${label} button ready`, 5000)
        await click('[data-report-send]')
        const want = expected.reportFailed.replace('{{error}}', sentence(expected[reasonKey]))
        const got = normalized(await waitFor(async () => {
          const text = normalized(await innerText('[data-report-error]'))
          return text === want ? text : ''
        }, `${label} error text`, 8000))
        check(got === want, `${language}: ${label} is localized`, { got, want })
        check(isClean(got) && !/\.\./.test(got), `${language}: ${label} has no raw text or double period`, got)
      }
      await reportError(`async () => ({ ok: false, delivery: 'rejected', detail: 'rejected' })`, 'report rejected error', 'reportRejected')
      await reportError(`async () => { throw new Error('mock network failure') }`, 'report thrown error', 'reportGeneric')
      await reportError(`async () => ({ ok: false, delivery: 'saved', detail: 'rate-limited-audit' })`, 'report rate-limit error', 'reportRate')
      await ev(`document.querySelector('[data-report-dialog] .settings-close')?.click()`)
      await waitFor(async () => !(await exists('[data-report-dialog]')), 'report closed')

      // 3. Script error details: runtime failure and {{max}} body limit.
      const advancedOpened = await openRibbonCommand('advancedTools')
      check(advancedOpened, `${language}: advanced tools command exists`)
      await waitFor(() => exists('[data-tab-key="script"]'), 'advanced dialog')
      await click('[data-tab-key="script"]')
      await waitFor(() => exists('[data-adv-pane="script"] textarea'), 'script tab')
      const runScript = async (code, label, want) => {
        await setValue('[data-adv-pane="script"] textarea', code, 'HTMLTextAreaElement')
        await click('[data-script-run]')
        const got = normalized(await waitFor(async () => {
          const text = normalized(await innerText('.toast-message'))
          return text === want ? text : ''
        }, `${label} toast`, 10000))
        check(got === want, `${language}: ${label} is localized`, { got, want })
        check(isClean(got), `${language}: ${label} has no raw text or placeholders`, got)
      }
      await runScript(`throw new Error('audit failure')`, 'script runtime error', `${expected.scriptError}: ${expected.scriptRuntime}`)
      await runScript(
        `for (let i = 0; i < 205; i += 1) { symcad.box('B' + i, { width: 10, height: 10, depth: 10 }) }`,
        'script body-limit error',
        `${expected.scriptError}: ${expected.scriptMax.replace('{{max}}', '200')}`,
      )
      await closeTopDialog()
      await waitFor(async () => !(await exists('[data-tab-key="script"]')), 'advanced closed')

      // 4. Part builder build error. Mount the real dialog with a failing
      // onCreate so the build-error path renders without waiting for a bad mesh.
      await ev(`(async () => {
        const reactModule = await import('/@id/react')
        const React = reactModule.default ?? reactModule
        const clientModule = await import('/@id/react-dom/client')
        const client = clientModule.default ?? clientModule
        const createRoot = client.createRoot ?? clientModule.createRoot
        const PartBuilderDialog = (await import('/src/renderer/components/parts/PartBuilderDialog.tsx')).default
        const host = document.createElement('div')
        host.id = 'audit-part-builder-host'
        document.body.appendChild(host)
        const root = createRoot(host)
        root.render(React.createElement(PartBuilderDialog, {
          initialKind: 'box',
          onClose: () => {},
          onCreate: () => { throw new Error('mock build failure') },
        }))
        window.__auditPartBuilder = { root, host }
        return true
      })()`)
      await waitFor(() => exists('#audit-part-builder-host .part-builder-modal'), 'mounted part builder')
      await click('#audit-part-builder-host [data-command="pbCreate"]')
      const partBuilderError = normalized(await waitFor(async () => {
        const text = normalized(await innerText('#audit-part-builder-host .pb-error'))
        return text ? text : ''
      }, 'part builder error', 5000))
      check(partBuilderError === expected.partBuilderFailed, `${language}: part builder error is localized`, { got: partBuilderError, want: expected.partBuilderFailed })
      check(isClean(partBuilderError), `${language}: part builder error has no raw text`, partBuilderError)
      await ev(`(() => { window.__auditPartBuilder?.root?.unmount(); window.__auditPartBuilder?.host?.remove(); return true })()`)
      await waitFor(async () => !(await exists('#audit-part-builder-host')), 'part builder unmounted')

      // 5. Manufacturing import default name and empty-name fallback.
      const manufacturingOpened = await openRibbonCommand('manufacturing')
      check(manufacturingOpened, `${language}: manufacturing command exists`)
      await waitFor(() => exists('[data-tab-key="import"]'), 'manufacturing dialog')
      await click('[data-tab-key="import"]')
      await sleep(200)
      const defaultName = await ev(`(() => {
        const pane = document.querySelector('[data-tab-pane="active"]')
        const input = [...(pane?.querySelectorAll('input') ?? [])].find((item) => !['file', 'number', 'checkbox'].includes(item.type))
        return input?.value ?? ''
      })()`)
      check(defaultName === expected.importDefaultName, `${language}: manufacturing import default name is localized`, { got: defaultName, want: expected.importDefaultName })
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect x="1" y="1" width="12" height="10"/></svg>'
      await setValue('[data-tab-pane="active"] textarea', svg, 'HTMLTextAreaElement')
      await clickButtonText('[data-tab-pane="active"]', expected.importParse)
      await waitFor(async () => {
        const disabled = await ev(`(() => {
          const pane = document.querySelector('[data-tab-pane="active"]')
          const button = [...(pane?.querySelectorAll('button') ?? [])].find((item) => (item.innerText || '').trim() === ${JSON.stringify(expected.importAdd)})
          return button ? button.disabled : true
        })()`)
        return !disabled
      }, 'import contours parsed')
      await ev(`(() => {
        const pane = document.querySelector('[data-tab-pane="active"]')
        const input = [...(pane?.querySelectorAll('input') ?? [])].find((item) => !['file', 'number', 'checkbox'].includes(item.type))
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, '')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await clickButtonText('[data-tab-pane="active"]', expected.importAdd)
      const addedToast = normalized(await waitFor(async () => {
        const text = normalized(await innerText('.toast-message'))
        return text.includes(expected.importAdded) ? text : ''
      }, 'import added toast', 8000))
      check(addedToast.includes(expected.importAdded), `${language}: import added toast is localized`, addedToast)
      await closeTopDialog()
      await waitFor(async () => !(await exists('[data-tab-key="import"]')), 'manufacturing closed')
      const meshNames = await ev(`(window.symcadDebugState?.() ?? []).map((mesh) => mesh.name)`)
      check(meshNames.includes(expected.importDefaultName), `${language}: empty import name falls back to localized default`, { names: meshNames, want: expected.importDefaultName })
    } catch (error) {
      check(false, `${language}: browser check failed`, String(error?.stack ?? error).slice(0, 700))
    }
  }
} catch (error) {
  check(false, 'browser harness failed', String(error?.stack ?? error).slice(0, 900))
} finally {
  try { harness.close() } catch { /* already gone */ }
}

log(failures.length ? `${failures.length} FAILED` : 'ALL PASS')
process.exit(failures.length ? 1 : 0)
