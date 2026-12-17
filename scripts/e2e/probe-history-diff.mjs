import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

/** Real-app probe: translated history diff, config import error and script insert guard. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13800 + (process.pid % 150))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const failures = []
const check = (ok, message, detail = '') => {
  if (!ok) failures.push(`${message}${detail ? ` (${detail})` : ''}`)
  log(ok ? 'PASS' : 'FAIL', message, detail)
}

const openAdvanced = async (client) => {
  await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
  await sleep(250)
  await client.evaluate(`document.querySelector('[data-command="advancedTools"]')?.click()`)
  await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'advanced dialog', 30000)
  await sleep(500)
}

const openTab = async (client, key) => {
  await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')?.click()`)
  await sleep(450)
}

const closeDialog = async (client) => {
  await client.evaluate(`(() => {
    const close = [...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent.trim() === '✕')
    close?.click()
    return Boolean(close)
  })()`)
  await waitFor(async () => !(await client.evaluate(`!!document.querySelector('[role="dialog"]')`)), 'dialog closed', 10000)
  await sleep(300)
}

const clickButton = async (client, text) => client.evaluate(`(() => {
  const button = [...document.querySelectorAll('[data-adv-pane] button')].find((entry) => entry.textContent.trim() === ${JSON.stringify(text)})
  button?.click()
  return Boolean(button)
})()`)

const setInputValue = async (client, selector, value) => client.evaluate(`(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  const proto = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)

const diffFlow = async (client, { save, compare, widthStep, visible, expect, forbidden }) => {
  await openAdvanced(client)
  await openTab(client, 'history')
  check(await setInputValue(client, '[data-adv-pane] input', 'Probe'), 'history: label typed')
  check(await clickButton(client, save), 'history: checkpoint saved', save)
  await sleep(450)
  const rows = await client.evaluate(`document.querySelectorAll('[data-adv-pane] table tbody tr').length`)
  check(rows >= 1, 'history: checkpoint row visible', String(rows))
  // Compare an unchanged document: the serialized save timestamp must not show as a change.
  check(await clickButton(client, compare), 'history: unchanged compare clicked', compare)
  await sleep(350)
  const unchanged = await client.evaluate(`document.querySelector('[data-adv-pane] pre')?.innerText ?? ''`)
  check(unchanged.trim() === '', 'history: unchanged document has no diff', unchanged.replace(/\s+/g, ' '))
  await closeDialog(client)
  const shown = await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.browser-toolbar button')].find((entry) => entry.title === ${JSON.stringify(visible)})
    button?.click()
    return Boolean(button)
  })()`)
  check(shown, 'history: part made visible', visible)
  await sleep(300)
  const selected = await client.evaluate(`(() => {
    const row = document.querySelector('.tree-row.tree-child')
    row?.click()
    return Boolean(row)
  })()`)
  check(selected, 'history: body selected for dimensions')
  await sleep(300)
  const bumped = await client.evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(widthStep)})
    button?.click()
    return Boolean(button)
  })()`)
  check(bumped, 'history: width +1 clicked', widthStep)
  await sleep(450)
  await openAdvanced(client)
  await openTab(client, 'history')
  check(await clickButton(client, compare), 'history: compare clicked', compare)
  await sleep(350)
  const diff = await client.evaluate(`document.querySelector('[data-adv-pane] pre')?.innerText ?? ''`)
  check(diff.includes(expect), 'history: diff is translated', diff.replace(/\s+/g, ' '))
  const numbers = diff.match(/(\d+)\s*→\s*(\d+)/)
  check(Boolean(numbers) && Number(numbers[2]) === Number(numbers[1]) + 1, 'history: diff shows width change', diff.replace(/\s+/g, ' '))
  check(!forbidden.test(diff), 'history: no raw English label', diff.replace(/\s+/g, ' '))
  await closeDialog(client)
}

const main = async () => {
  const { child, client } = await launch(port, 'probe-history')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)

    await diffFlow(client, {
      save: 'Saglabāt atskaites punktu', compare: 'Salīdzināt ar pašreizējo', visible: 'Redzams',
      widthStep: 'button[aria-label="Platums +1"]', expect: 'Platums:', forbidden: /(^|\n)\s*width\s*:/,
    })

    await openAdvanced(client)
    await openTab(client, 'config')
    await setInputValue(client, '[data-adv-pane] textarea', 'not a design table')
    check(await clickButton(client, 'Importēt dizaina tabulu'), 'config: import clicked')
    await sleep(300)
    const toast = await client.evaluate(`document.querySelector('.toast-message')?.innerText ?? ''`)
    check(toast.includes('Konfigurāciju tabulu nevarēja nolasīt'), 'config: translated import error', toast.trim())
    await openTab(client, 'script')
    const disabled = await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('[data-adv-pane] button')].find((entry) => entry.textContent.trim() === 'Pievienot ķermeņus skatam')
      return button ? button.disabled : null
    })()`)
    check(disabled === true, 'script: insert disabled before run', String(disabled))
    check(await clickButton(client, 'Palaist skriptu'), 'script: run clicked')
    await sleep(700)
    const enabled = await client.evaluate(`(() => {
      const button = [...document.querySelectorAll('[data-adv-pane] button')].find((entry) => entry.textContent.trim() === 'Pievienot ķermeņus skatam')
      return button ? button.disabled : null
    })()`)
    check(enabled === false, 'script: insert enabled after run', String(enabled))
    await closeDialog(client)

    // Switch to English and repeat the history flow.
    await client.evaluate(`(() => {
      try {
        const raw = localStorage.getItem('symcad-settings')
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
        parsed.state = { ...(parsed.state || {}), language: 'en' }
        localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      } catch { /* replaced on next write */ }
      localStorage.setItem('symcad-language', 'en')
      return true
    })()`)
    await client.evaluate('location.reload()')
    await sleep(2500)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reload en', 30000)
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace en', 40000)
    await sleep(700)

    await diffFlow(client, {
      save: 'Save checkpoint', compare: 'Compare with current', visible: 'Visible',
      widthStep: 'button[aria-label="Width +1"]', expect: 'Width:', forbidden: /(^|\n)\s*Platums\s*:/,
    })

    log('done ·', failures.length, 'failures')
    if (failures.length) {
      for (const failure of failures) log('FAILED:', failure)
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
