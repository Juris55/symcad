import { writeFileSync } from 'node:fs'
import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)

const issues = []
const sections = []
const ribbons = []

try {
  const one = await launch(9861, 'settings-audit')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(800)

  // Collect renderer errors for the whole run.
  await client.evaluate(`(() => {
    window.__symAuditErrors = []
    window.addEventListener('error', (event) => window.__symAuditErrors.push(String(event.message)))
    window.addEventListener('unhandledrejection', (event) => window.__symAuditErrors.push(String(event.reason)))
    return true
  })()`)

  await click('.avatar-button')
  await waitFor(async () => await exists('.settings-modal'), 'settings')
  await sleep(500)

  const navIds = await client.evaluate("(() => [...document.querySelectorAll('.settings-nav button[data-section]')].map((b) => b.dataset.section))()")
  log('settings sections', JSON.stringify(navIds))

  for (const id of navIds) {
    const clicked = await client.evaluate(`(() => { const b=document.querySelector('.settings-nav button[data-section=${JSON.stringify(id)}]'); b?.click(); return Boolean(b) })()`)
    if (!clicked) { issues.push(`settings nav ${id} missing`); continue }
    await sleep(400)
    const info = await client.evaluate(`(() => {
      const modal = document.querySelector('.settings-modal')
      const text = modal?.innerText ?? ''
      const switches = [...modal.querySelectorAll('[role=switch]')]
      return {
        rows: modal.querySelectorAll('.su-row').length,
        switches: switches.length,
        inputs: modal.querySelectorAll('input').length,
        selects: modal.querySelectorAll('select').length,
        buttons: modal.querySelectorAll('button').length,
        textLength: text.length,
        rawKeys: (text.match(/\\b(?:ui|app|su)\\.[a-z_]+/gi) ?? []).slice(0, 5),
        broken: /\\b(undefined|NaN)\\b/.test(text),
      }
    })()`)
    if (info.textLength < 80) issues.push(`section ${id} renders almost nothing (${info.textLength} chars)`)
    if (info.rawKeys.length) issues.push(`section ${id} shows raw i18n keys: ${info.rawKeys.join(', ')}`)
    if (info.broken) issues.push(`section ${id} shows undefined/NaN`)

    // Exercise every switch: it must flip aria-checked, then restore. Re-find
    // by label so a toggle that adds/removes rows cannot shift the index.
    const switchLabels = await client.evaluate("(() => [...document.querySelectorAll('.settings-modal [role=switch]')].map((el) => el.getAttribute('aria-label') || ''))()")
    log('section', id, 'switches', switchLabels.length)
    for (const label of switchLabels.filter(Boolean)) {
      const result = await client.evaluate(`(() => {
        const el = [...document.querySelectorAll('.settings-modal [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        if (!el) return { found: false }
        const before = el.getAttribute('aria-checked')
        el.click()
        return { found: true, before }
      })()`)
      if (!result.found) continue
      await sleep(150)
      const after = await client.evaluate(`(() => {
        const el = [...document.querySelectorAll('.settings-modal [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        return el?.getAttribute('aria-checked') ?? null
      })()`)
      if (after !== null && result.before === after) issues.push(`switch "${label}" in ${id} did not change state`)
      await client.evaluate(`(() => {
        const el = [...document.querySelectorAll('.settings-modal [role=switch]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(label)})
        el?.click()
        return true
      })()`)
      await sleep(120)
    }

    // Exercise every select / number / range control in the section. Values are
    // changed, verified and restored, so a control that is visually present but
    // not connected to the store is reported instead of passing silently.
    const controls = await client.evaluate(`(() => {
      const modal = document.querySelector('.settings-modal')
      return {
        selects: [...modal.querySelectorAll('select.su-select')].map((el) => ({
          label: el.getAttribute('aria-label') || '', value: el.value,
          options: [...el.options].map((o) => o.value),
        })),
        numbers: [...modal.querySelectorAll('input[type=number]')].map((el) => ({
          label: el.getAttribute('aria-label') || '', value: el.value,
          min: el.getAttribute('min'), max: el.getAttribute('max'), step: el.getAttribute('step'),
        })),
        ranges: [...modal.querySelectorAll('input[type=range]')].map((el) => ({
          label: el.getAttribute('aria-label') || '', value: el.value,
          min: el.getAttribute('min'), max: el.getAttribute('max'),
        })),
      }
    })()`)
    const scoped = `document.querySelector('.settings-modal')`
    log('controls', id, 'selects', controls.selects.length, 'numbers', controls.numbers.length, 'ranges', controls.ranges.length)
    const skipLabel = /valoda|language|язык|kalba|keel|тіл|sprache/i
    for (const select of controls.selects) {
      if (!select.label || skipLabel.test(select.label)) continue
      const next = select.options.find((value) => value !== select.value)
      if (!next) continue
      const changed = await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        if (!el) return null
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(next)})
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return el.value
      })()`)
      await sleep(180)
      const after = await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        return el?.value ?? null
      })()`)
      if (changed !== next || after !== next) issues.push(`select "${select.label}" in ${id} did not apply ${next} (now ${after})`)
      await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('select.su-select')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(select.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(select.value)})
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(120)
    }
    for (const number of controls.numbers) {
      if (!number.label || !Number.isFinite(Number(number.value))) continue
      const min = Number(number.min)
      const max = Number(number.max)
      const current = Number(number.value)
      const hasRange = number.min !== null && number.max !== null && number.min !== '' && number.max !== ''
      const next = hasRange
        ? (current > (min + max) / 2 ? Math.max(min, min + (current - min) / 2) : Math.min(max, max - (max - current) / 2))
        : current + 1
      if (!Number.isFinite(next) || next === current) continue
      await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('input[type=number]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(number.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(String(next))})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        el.dispatchEvent(new Event('blur', { bubbles: true }))
        return true
      })()`)
      await sleep(150)
      const after = await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('input[type=number]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(number.label)})
        return el?.value ?? null
      })()`)
      if (after === null || Number(after) === current) issues.push(`number "${number.label}" in ${id} did not change (${number.value} -> ${after})`)
      await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('input[type=number]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(number.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(number.value)})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(100)
    }
    for (const range of controls.ranges) {
      if (!range.label) continue
      const min = Number(range.min)
      const max = Number(range.max)
      if (!Number.isFinite(min) || !Number.isFinite(max)) continue
      const next = (min + max) / 2
      await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('input[type=range]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(range.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(String(next))})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await sleep(120)
      await client.evaluate(`(() => {
        const el = [...${scoped}.querySelectorAll('input[type=range]')].find((item) => (item.getAttribute('aria-label') || '') === ${JSON.stringify(range.label)})
        if (!el) return false
        const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        set.call(el, ${JSON.stringify(range.value)})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`)
      await sleep(80)
    }

    sections.push({ id, ...info, selects: controls.selects.length, numbers: controls.numbers.length, ranges: controls.ranges.length })
  }

  // AI section must expose a connection test button.
  const aiTest = await client.evaluate(`(() => {
    const modal = document.querySelector('.settings-modal')
    return !![...modal.querySelectorAll('button')].find((b) => /test|pārbaud|провер|testen/i.test(b.innerText || b.getAttribute('aria-label') || ''))
  })()`)
  if (!aiTest) issues.push('AI connection test button not found in settings')
  log('AI test button', aiTest)

  await click('.settings-modal header > button, .settings-modal .su-close')
  await sleep(400)
  if (await exists('.settings-modal')) {
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.settings-modal button')].find((x)=>/aizvērt|close|done|gatavs/i.test(x.innerText||'')); b?.click(); return true })()")
    await sleep(400)
  }
  log('settings closed', !(await exists('.settings-modal')))

  const tabs = await client.evaluate("(() => [...document.querySelectorAll('.workspace-tab[data-tab]')].map((b) => b.dataset.tab))()")
  log('ribbon tabs', JSON.stringify(tabs))
  for (const tab of tabs) {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
    await sleep(350)
    const info = await client.evaluate(`(() => {
      const chips = [...document.querySelectorAll('.su-commandbar-button')]
      const labels = chips.map((b) => (b.getAttribute('aria-label') || b.title || '').trim())
      return {
        commands: chips.length,
        empty: labels.filter((label) => !label).length,
        raw: labels.filter((label) => /\\b(?:ui|app|su)\\.[a-z_]+/i.test(label) || /undefined|NaN/.test(label)).slice(0, 5),
        keys: chips.map((b) => b.dataset.command).filter(Boolean),
      }
    })()`)
    if (info.commands < 3) issues.push(`ribbon ${tab} rendered only ${info.commands} commands`)
    if (info.empty) issues.push(`ribbon ${tab} has ${info.empty} commands without a label`)
    if (info.raw.length) issues.push(`ribbon ${tab} raw labels: ${info.raw.join(', ')}`)
    ribbons.push({ tab, ...info })
  }

  // Click every safe view/visibility command across all tabs and confirm none
  // throws. Pattern buttons open the quick popover; close it with Escape.
  const safe = new Set(['fitView', 'zoomIn', 'zoomOut', 'isometric', 'front', 'top', 'right', 'viewFrontXy', 'viewBaseXz', 'viewSideYz', 'viewIso3d', 'viewCubeLabel', 'section', 'sectionInspect', 'measure', 'measureInspect', 'measureAngle', 'measureRadius', 'dimRadius', 'dimDiameter', 'arrayLinear', 'arrayCircular'])
  let clickedSafe = 0
  for (const tab of tabs) {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab=${JSON.stringify(tab)}]')?.click(); return true })()`)
    await sleep(220)
    const keys = await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button[data-command]')].map((b) => b.dataset.command))()")
    for (const key of keys.filter((k) => safe.has(k))) {
      await client.evaluate(`(() => { document.querySelector('.su-commandbar-button[data-command=${JSON.stringify(key)}]')?.click(); return true })()`)
      clickedSafe += 1
      await sleep(180)
      if (await exists('.pattern-popover')) {
        await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await sleep(150)
      }
      if (await exists('.modal-backdrop, .settings-modal, .part-builder')) {
        // Measure/pick modes are fine; only close something that actually opened
        // a modal over the workspace.
        if (await exists('.settings-modal')) { await click('.settings-modal header button'); await sleep(150) }
      }
    }
  }
  log('safe commands clicked', clickedSafe)

  await sleep(400)
  const errors = await client.evaluate('window.__symAuditErrors ?? []')
  if (errors.length) issues.push(`renderer errors: ${errors.slice(0, 5).join(' | ')}`)

  const report = { sections, ribbons, clickedSafe, errors, issues }
  writeFileSync('.tmp/settings-audit.json', JSON.stringify(report, null, 1), 'utf8')
  log('sections audited', sections.length, 'ribbons audited', ribbons.length)
  log('ISSUES', issues.length ? JSON.stringify(issues, null, 1) : 'none')
  log(issues.length ? 'AUDIT FAIL' : 'AUDIT OK')

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(500)
  await exitChild(one.child, 1500)
  process.exit(issues.length ? 1 : 0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  writeFileSync('.tmp/settings-audit-error.txt', String(error?.stack ?? error), 'utf8')
  killApp(9861)
  process.exit(1)
}
