import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

/**
 * Browser smoke test of the whole Manufacturing dialog (19 tabs) and the
 * Advanced tools dialog (12 tabs).
 *
 * Every tab must render real content, with an empty scene and again with a
 * furniture body in it, and must not log an error. The same tour is repeated in
 * all eight interface languages, checking that no untranslated key or Latvian
 * text leaks into another language.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13400 + (process.pid % 300))
const dir = join(outDir, 'tools-tabs')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const MANUFACTURING_TABS = [
  'brep', 'cam', 'furniture', 'project', 'labels', 'laser', 'simulation', 'import', 'nesting',
  'sheet', 'mates', 'bom', 'clash', 'tolerance', 'cost', 'audit', 'analysis', 'macro', 'settings',
]
const ADVANCED_TABS = ['exchange', 'drawings', 'kinematics', 'fea', 'standards', 'fits', 'ai', 'config', 'surface', 'script', 'history', 'tnp']
const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']

const problems = []
const record = (ok, message) => {
  if (!ok) problems.push(message)
  log(ok ? 'PASS' : 'FAIL', message)
}

const RAW_KEY = /(?:^|[\s"'(])(man_|adv_|project_|furn_|hw_|catalog_|matf_|sim_|laser_|nest_|cost_|tol_|clash_|bom_)[a-z0-9_]+/i
const LATVIAN_MARKS = /[āēģīķļņ]/i
const LATVIAN_WORDS = /\b(korpuss|skapis|plaukts|plaukti|durvis|atvilktne|atvilktnes|kumode|gulta|galds|galdiņš|sols|kaste|lāde|ozols|priede|balts|augsts|atvērts|sienas|stūra|bērnu|virtuves|vannas|biroja|garāžas|veļas|apavu|nakts|rakstām|dator|konsoļu)\b/i

const installErrors = async (client) => client.evaluate(`(() => {
  window.__tabErrors = []
  const push = (value) => { const text = String(value).replace(/\\s+/g, ' ').slice(0, 300); window.__tabErrors.push(text) }
  const original = console.error
  console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
  window.addEventListener('error', (event) => push(event.message))
  window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
  return true
})()`)

const takeErrors = async (client) => {
  const all = await client.evaluate(`(window.__tabErrors || []).slice()`)
  await client.evaluate(`(() => { window.__tabErrors = []; return true })()`)
  return all.filter((message) => !/WebGL|ResizeObserver|GPU stall|Electron Security/i.test(message))
}

const openCommand = async (client, command, label) => {
  await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
  await sleep(250)
  await client.evaluate(`document.querySelector('[data-command="${command}"]')?.click()`)
  await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), label, 30000)
  await sleep(500)
}

const closeDialog = async (client) => {
  await client.evaluate(`(() => {
    const close = [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.trim() === '✕')
    close?.click()
    return Boolean(close)
  })()`)
  await waitFor(async () => !(await client.evaluate(`!!document.querySelector('[role="dialog"]')`)), 'dialog closed', 10000)
  await sleep(350)
}

/** Open one tab and return its visible text. */
const openTab = async (client, key, paneSelector, shotName) => {
  const clicked = await client.evaluate(`(() => {
    const button = document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')
    if (!button) return false
    button.click()
    return true
  })()`)
  await sleep(450)
  const text = await client.evaluate(`(() => {
    const pane = document.querySelector(${JSON.stringify(paneSelector)})
    return pane ? pane.innerText : ''
  })()`)
  if (shotName) {
    try {
      const rect = await client.evaluate(`(() => {
        const dialog = document.querySelector('[role="dialog"]')
        if (!dialog) return null
        const box = dialog.getBoundingClientRect()
        return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
      })()`)
      if (rect) {
        const shot = await client.send('Page.captureScreenshot', {
          format: 'png', captureBeyondViewport: false,
          clip: { x: rect.x, y: rect.y, width: rect.width, height: Math.min(rect.height, 740), scale: 1 },
        })
        writeFileSync(join(dir, `${shotName}.png`), Buffer.from(shot.data, 'base64'))
      }
    } catch (error) {
      log('shot failed', shotName, String(error?.message ?? error))
    }
  }
  return { clicked, text }
}

const checkText = (language, label, text) => {
  if (RAW_KEY.test(text)) return `${language}:${label}: raw key in "${(text.match(RAW_KEY) ?? [''])[0]}"`
  if (language !== 'lv' && (LATVIAN_MARKS.test(text) || LATVIAN_WORDS.test(text))) {
    const mark = (text.match(LATVIAN_MARKS) ?? text.match(LATVIAN_WORDS) ?? [''])[0]
    return `${language}:${label}: Latvian "${mark}" in ${text.slice(0, 120).replace(/\s+/g, ' ')}`
  }
  return ''
}

const tourDialog = async (client, { language, tabs, paneSelector, prefix, screenshots, label }) => {
  for (const key of tabs) {
    const started = Date.now()
    try {
      const { clicked, text } = await openTab(client, key, paneSelector, screenshots ? `${prefix}-${key}` : '')
      const errors = await takeErrors(client)
      record(clicked, `${language}:${label}: tab ${key} opens`)
      record(text.trim().length > 15, `${language}:${label}: tab ${key} shows content (${text.trim().length} chars)`)
      record(errors.length === 0, `${language}:${label}: tab ${key} no errors${errors.length ? ` (${errors[0]})` : ''}`)
      const textProblem = checkText(language, `${label}/${key}`, text)
      record(!textProblem, textProblem || `${language}:${label}: tab ${key} translated`)
      log('tab', `${language}:${label}`, key, `${Date.now() - started} ms`)
    } catch (error) {
      record(false, `${language}:${label}: tab ${key} failed: ${String(error?.message ?? error).slice(0, 160)}`)
      // Recover so the rest of the tabs still get tested.
      try {
        await client.evaluate(`(() => {
          const safe = document.querySelector('[role="dialog"] nav button[data-tab-key="settings"], [role="dialog"] nav button[data-tab-key="exchange"]')
          safe?.click()
          return true
        })()`)
        await sleep(400)
      } catch { /* the renderer may still be busy; the next tab will show it */ }
    }
  }
}

const main = async () => {
  const { child, client } = await launch(port, 'tools-tabs')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await installErrors(client)

    // 1. Manufacturing tabs on an empty scene, in Latvian, with screenshots.
    await openCommand(client, 'manufacturing', 'manufacturing dialog')
    await tourDialog(client, {
      language: 'lv', tabs: MANUFACTURING_TABS, paneSelector: '[data-tab-pane="active"]',
      prefix: 'mfg', screenshots: true, label: 'manufacturing/empty',
    })

    // 2. Create a furniture body, then tour every tab again with the body present.
    await openTab(client, 'project', '[data-tab-pane="active"]')
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-catalog-section]')
      if (select) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        setter.call(select, 'kitchen')
        select.dispatchEvent(new Event('change', { bubbles: true }))
      }
      return true
    })()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[data-catalog-open-row="base-cabinet"]')?.click()`)
    await sleep(1200)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2500)
    await takeErrors(client)
    await tourDialog(client, {
      language: 'lv', tabs: MANUFACTURING_TABS, paneSelector: '[data-tab-pane="active"]',
      prefix: 'mfg-body', screenshots: true, label: 'manufacturing/body',
    })
    await closeDialog(client)

    // 3. Advanced tools tabs with the body present, in Latvian, with screenshots.
    await openCommand(client, 'advancedTools', 'advanced tools dialog')
    await tourDialog(client, {
      language: 'lv', tabs: ADVANCED_TABS, paneSelector: '[data-adv-pane]',
      prefix: 'adv', screenshots: true, label: 'advanced',
    })
    await closeDialog(client)

    // 4. The same tour in all eight languages without screenshots. The app
    // keeps the chosen language in its persisted settings store, so both that
    // store and the i18n cache are set before the reload.
    for (const language of LANGUAGES) {
      await client.evaluate(`(() => {
        try {
          const raw = localStorage.getItem('symcad-settings')
          const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
          parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
          localStorage.setItem('symcad-settings', JSON.stringify(parsed))
        } catch { /* a broken store is replaced on the next write */ }
        localStorage.setItem('symcad-language', ${JSON.stringify(language)})
        return true
      })()`)
      await client.evaluate('location.reload()')
      await sleep(2500)
      await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, `reload ${language}`, 30000)
      await sleep(700)
      await client.evaluate("document.querySelector('.start-card.primary')?.click()")
      await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), `workspace ${language}`, 40000)
      await sleep(700)
      await installErrors(client)
      await openCommand(client, 'manufacturing', `manufacturing ${language}`)
      await tourDialog(client, {
        language, tabs: MANUFACTURING_TABS, paneSelector: '[data-tab-pane="active"]',
        prefix: `mfg-${language}`, screenshots: false, label: 'manufacturing',
      })
      await closeDialog(client)
      await openCommand(client, 'advancedTools', `advanced ${language}`)
      await tourDialog(client, {
        language, tabs: ADVANCED_TABS, paneSelector: '[data-adv-pane]',
        prefix: `adv-${language}`, screenshots: false, label: 'advanced',
      })
      await closeDialog(client)
      log('language done', language)
    }

    writeFileSync(join(dir, 'report.json'), JSON.stringify({ problems }, null, 2))
    log('done ·', problems.length, 'problems')
    if (problems.length) {
      for (const problem of problems.slice(0, 40)) log('PROBLEM', problem)
      process.exitCode = 1
    }
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
