import { launch, waitFor, exitChild, killApp, log } from './lib.mjs'

/**
 * Izskats → Gaišā tēma un Pielāgotā tēma jāsasniedz arī Ražošanas un
 * Paplašināto rīku logos.
 *
 * The manufacturing and advanced-tools windows used to paint their own dark
 * slate surfaces, so the light theme — and any shop-made theme — stopped at
 * their edge. This check turns the light theme on in Iestatījumi → Izskats,
 * opens both windows and measures the colours the browser actually paints,
 * then repeats it with a pale custom palette and finally with the dark theme.
 */
const port = 9550
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 320))
}

/** 0 = black, 1 = white, from a computed `rgb()`/`rgba()` colour. */
const luminance = (color) => {
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color || '')
  if (!match) return null
  const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])]
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

const MEASURE = `(() => {
  const modals = [...document.querySelectorAll('[role="dialog"]')]
    .filter((node) => !node.querySelector('.settings-modal') && !node.classList.contains('settings-modal'))
  const modal = modals[modals.length - 1]
  if (!modal) return null
  const panel = modal.querySelector(':scope > div') || modal
  const field = panel.querySelector('input[type=number], input[type=text], select')
  const pick = (node) => {
    if (!node) return null
    const style = getComputedStyle(node)
    return { background: style.backgroundColor, color: style.color, border: style.borderTopColor }
  }
  return { modal: pick(modal), panel: pick(panel), field: pick(field), text: (panel.innerText || '').slice(0, 80) }
})()`

/** The canvas of the open drawing tab: its own background is what the eye calls a black block. */
const DRAWING = `(() => {
  const modals = [...document.querySelectorAll('[role="dialog"]')]
    .filter((node) => !node.querySelector('.settings-modal') && !node.classList.contains('settings-modal'))
  const modal = modals[modals.length - 1]
  const svg = modal?.querySelector('[data-tab-pane="active"] svg')
  if (!svg) return null
  const style = getComputedStyle(svg)
  return { background: style.backgroundColor, colour: style.color }
})()`

const main = async () => {
  const { child, client } = await launch(port, 'theme-surfaces')
  try {
    await sleep(1200)
    await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('button')]
      const hit = buttons.find((b) => /darbviet|workspace|рабоч|arbeits|darbo|töö|жұмыс/i.test(b.textContent || ''))
      if (hit) { hit.click(); return true }
      return false
    })()`)
    await sleep(1600)

    const openSettings = async () => {
      await client.evaluate(`document.querySelector('.avatar-button')?.click()`)
      await waitFor(() => client.evaluate(`!!document.querySelector('.settings-modal')`), 'settings modal')
      await client.evaluate(`document.querySelector('[data-section="appearance"]')?.click()`)
      await sleep(300)
    }
    const closeSettings = async () => {
      await client.evaluate(`document.querySelector('.settings-modal header button')?.click()`)
      await sleep(350)
    }
    const openWindow = async (command) => {
      await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
      await sleep(350)
      const clicked = await client.evaluate(`(() => { const hit = document.querySelector('[data-command="${command}"]'); hit?.click(); return Boolean(hit) })()`)
      await sleep(1200)
      return clicked
    }
    const openDrawing = async (tabKey) => {
      const clicked = await client.evaluate(`(() => { const hit = document.querySelector('[data-tab-key="${tabKey}"]'); hit?.click(); return Boolean(hit) })()`)
      await sleep(700)
      return clicked
    }
    const closeWindow = async () => {
      await client.evaluate(`(() => {
        const modal = [...document.querySelectorAll('[role="dialog"]')].filter((node) => !node.querySelector('.settings-modal')).pop()
        const button = modal?.querySelector('header button')
        button?.click()
        return Boolean(button)
      })()`)
      await sleep(500)
    }

    // ── Light theme ────────────────────────────────────────────────────────
    await openSettings()
    await client.evaluate(`document.querySelector('[data-value="light"]')?.click()`)
    await sleep(500)
    const themeOn = await client.evaluate(`document.documentElement.dataset.theme === 'light'`)
    await closeSettings()

    const projectOpened = await openWindow('manufacturingProject')
    const project = await client.evaluate(MEASURE)
    record('Gaišā tēma: Ražošanas logs ir gaišs',
      themeOn && projectOpened && Boolean(project)
        && luminance(project.modal.background) !== null && luminance(project.panel.background) > 0.85
        && luminance(project.panel.color) < 0.4
        && (!project.field || luminance(project.field.background) > 0.85),
      project && { panel: project.panel, field: project.field, text: project.text.slice(0, 40) })
    const lightDrawing = (await openDrawing('sheet')) ? await client.evaluate(DRAWING) : null
    record('Gaišā tēma: tehniskais rasējums ir uz gaiša papīra',
      Boolean(lightDrawing) && luminance(lightDrawing.background) > 0.85,
      lightDrawing)
    await closeWindow()

    const advancedOpened = await openWindow('advancedTools')
    const advanced = await client.evaluate(MEASURE)
    record('Gaišā tēma: Paplašināto rīku logs ir gaišs',
      advancedOpened && Boolean(advanced)
        && luminance(advanced.panel.background) > 0.85 && luminance(advanced.panel.color) < 0.4
        && (!advanced.field || luminance(advanced.field.background) > 0.85),
      advanced && { panel: advanced.panel, field: advanced.field, text: advanced.text.slice(0, 40) })
    await closeWindow()

    // ── Custom theme ───────────────────────────────────────────────────────
    await openSettings()
    const paletteSet = await client.evaluate(`(() => {
      const inputs = [...document.querySelectorAll('.su-color-grid input[type=color]')]
      if (inputs.length < 8) return false
      const set = (input, value) => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
      }
      // appBg, panelBg, panelRaised, text, textMuted, accent
      set(inputs[0], '#f2f5f8')
      set(inputs[1], '#fbfcfd')
      set(inputs[2], '#ffffff')
      set(inputs[5], '#1b2530')
      set(inputs[6], '#5c6773')
      set(inputs[7], '#116e5f')
      return true
    })()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-value="custom"]')?.click()`)
    await sleep(600)
    const customOn = await client.evaluate(`JSON.parse(localStorage.getItem('symcad-settings') || '{}').state?.theme === 'custom'`)
    await closeSettings()

    await openWindow('manufacturing')
    const custom = await client.evaluate(MEASURE)
    record('Pielāgotā tēma: Ražošanas logs seko veikala paletei',
      paletteSet && customOn && Boolean(custom)
        && luminance(custom.panel.background) > 0.85 && luminance(custom.panel.color) < 0.4
        && custom.field !== null && luminance(custom.field.background) > 0.85,
      custom && { panel: custom.panel, field: custom.field })
    const customDrawing = (await openDrawing('sheet')) ? await client.evaluate(DRAWING) : null
    record('Pielāgotā tēma: gaišais rasējums seko paletei, nevis paliek melns',
      Boolean(customDrawing) && luminance(customDrawing.background) > 0.85,
      customDrawing)
    await closeWindow()

    await openWindow('advancedTools')
    const customAdvanced = await client.evaluate(MEASURE)
    record('Pielāgotā tēma: Paplašināto rīku logs seko veikala paletei',
      Boolean(customAdvanced) && luminance(customAdvanced.panel.background) > 0.85
        && luminance(customAdvanced.panel.color) < 0.4,
      customAdvanced && { panel: customAdvanced.panel })
    await closeWindow()

    // ── Dark theme still dark ──────────────────────────────────────────────
    await openSettings()
    await client.evaluate(`document.querySelector('[data-value="dark"]')?.click()`)
    await sleep(500)
    await closeSettings()
    await openWindow('manufacturingProject')
    const dark = await client.evaluate(MEASURE)
    record('Tumšā tēma paliek tumša',
      Boolean(dark) && luminance(dark.panel.background) < 0.25 && luminance(dark.panel.color) > 0.7,
      dark && { panel: dark.panel })
    const darkDrawing = (await openDrawing('sheet')) ? await client.evaluate(DRAWING) : null
    record('Tumšā tēma: rasējums paliek uz tumšās plāksnes',
      Boolean(darkDrawing) && luminance(darkDrawing.background) < 0.3,
      darkDrawing)
    await closeWindow()

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 8000)
    if (exitCode === 'timeout') killApp(port)
  } finally {
    try { client.close() } catch { /* already gone */ }
    killApp(port)
  }

  const failed = results.filter((entry) => !entry.ok)
  log(`\n${results.length - failed.length}/${results.length} checks passed`)
  for (const entry of failed) log('FAILED:', entry.name)
  process.exitCode = failed.length ? 1 : 0
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
