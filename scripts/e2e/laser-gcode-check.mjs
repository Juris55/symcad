import { mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, outDir, killApp } from './lib.mjs'

/**
 * Checks the laser G-code import, the nesting G-code export and the simulator
 * against the built app.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 9951)
const exportDir = join(outDir, 'laser-gcode-export')
rmSync(exportDir, { recursive: true, force: true })
mkdirSync(exportDir, { recursive: true })
process.env.SYMCAD_TEST_EXPORT_DIR = exportDir

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}
const dialogText = (client) => client.evaluate(`(document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerText || '')`)
const openTab = async (client, key) => {
  await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')?.click()`)
  await sleep(320)
}

const createBox = async (client) => {
  await client.evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.workspace-tab')]
    const hit = tabs.find((tab) => /cietviel/i.test(tab.innerText || ''))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(500)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const hit = buttons.find((b) => /^(Kaste|Box)$/i.test((b.getAttribute('aria-label') || b.innerText || '').trim()))
    hit?.click()
    return Boolean(hit)
  })()`)
  await waitFor(() => client.evaluate(`!!document.querySelector('.part-builder-modal')`), 'part builder')
  await sleep(300)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('.part-builder-modal button')]
    const hit = buttons.find((b) => /Izveidot detaļu/.test(b.innerText || ''))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(900)
}

const latest = (extension) => readdirSync(exportDir).filter((name) => name.endsWith(extension)).sort().at(-1) ?? ''
const waitExport = async (extension, timeoutMs = 12000) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const name = latest(extension)
    if (name) return { name, contents: readFileSync(join(exportDir, name), 'utf8') }
    await sleep(250)
  }
  return { name: '', contents: '' }
}

const main = async () => {
  const { child, client } = await launch(port, 'laser-gcode')
  try {
    await sleep(1200)
    await client.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => /darbviet|workspace/i.test(b.textContent || ''))
      hit?.click()
      return Boolean(hit)
    })()`)
    await sleep(1500)
    await createBox(client)
    await createBox(client)

    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(600)
    await openTab(client, 'laser')

    const laserText = await dialogText(client)
    record('Lāzers: G-koda ievade redzama', laserText.includes('CNC lāzera G-kods'), '')
    const hasSteel = await client.evaluate(`[...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] option')].some((o) => (o.textContent || '').includes('Tērauds'))`)
    record('Lāzers: tērauda materiāls pieejams', hasSteel, '')

    const sample = ['; imported program', 'G21 G90', 'G0 X0 Y0', 'M4 S800', 'G1 X40 Y0 F900', 'G1 X40 Y30', 'G1 X0 Y30', 'G1 X0 Y0', 'M5', 'G0 X0 Y0'].join('\n')
    await client.evaluate(`(() => {
      const area = document.querySelector('[data-laser-gcode]')
      if (!area) return false
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, ${JSON.stringify(sample)})
      area.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(150)
    await client.evaluate(`document.querySelector('[data-laser-gcode-add]')?.click()`)
    await sleep(600)
    const added = await dialogText(client)
    log('laser tab after add:', added.slice(-700).replace(/\n/g, ' | '))
    record('G-kods: imports pievienots darbam', added.includes('9 rindas') && added.includes('4 kustības'), (added.match(/[0-9]+ rindas[^\n]*/) || [''])[0])
    record('G-kods: griezuma garums 140 mm', added.includes('Griešanas garums') && added.includes('140 mm'), '')

    // Custom sheet size is used by the planner.
    await client.evaluate(`(() => {
      const select = [...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] select')].find((s) => [...s.options].some((o) => o.value === 'custom'))
      if (!select) return false
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, 'custom')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(400)
    const customInputs = await client.evaluate(`document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] input[type="number"]').length`)
    record('Loksne: pielāgots izmērs', customInputs >= 2, `number inputs=${customInputs}`)

    await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] button')]
      const hit = buttons.find((b) => (b.innerText || '').includes('Simulēt'))
      hit?.click()
      return Boolean(hit)
    })()`)
    await sleep(1200)
    const sim = await dialogText(client)
    log('simulation text:', sim.slice(0, 500).replace(/\n/g, ' | '))
    record('Simulators: lāzera simulācija atvērta', sim.includes('Lāz') || sim.includes('Laser'), sim.slice(0, 60).replace(/\n/g, ' | '))

    await openTab(client, 'nesting')
    const nesting = await dialogText(client)
    record('Nestings: G-koda poga redzama', nesting.includes('Ģenerēt G-kodu'), '')
    await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] button')]
      const hit = buttons.find((b) => (b.innerText || '').includes('Ģenerēt G-kodu'))
      hit?.click()
      return Boolean(hit)
    })()`)
    const nestGcode = await waitExport('.nc')
    record('Nestings: G-kods saglabāts', (nestGcode.contents.includes('M4 S') || nestGcode.contents.includes('M3 S')) && nestGcode.contents.includes('G1 X'), nestGcode.name)
  } finally {
    killApp(port)
    void child
  }
  const failed = results.filter((entry) => !entry.ok)
  log(`laser-gcode-check: ${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exitCode = 1
}

void main()
