import { mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, outDir, killApp } from './lib.mjs'

/**
 * Checks the CAM G-code import, the CNC simulator source and the nest G-code
 * export against the built app.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 9952)
const exportDir = join(outDir, 'cnc-gcode-export')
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
  const { child, client } = await launch(port, 'cnc-gcode')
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
    await openTab(client, 'cam')

    const cam = await dialogText(client)
    record('CAM: G-koda ievade redzama', cam.includes('CNC G-kods'), '')
    record('CAM: nestings redzams', cam.includes('Nestings loksnei'), '')

    const sample = [
      '; imported cnc program', 'G21 G90', 'G0 Z5', 'M3 S12000', 'G0 X0 Y0',
      'G1 Z-1.5 F600', 'G1 X50 Y0', 'G1 X50 Y40', 'G1 X0 Y40', 'G1 X0 Y0',
      'G0 Z5', 'M5', 'M30',
    ].join('\n')
    await client.evaluate(`(() => {
      const area = document.querySelector('[data-cam-gcode]')
      if (!area) return false
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, ${JSON.stringify(sample)})
      area.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(150)
    await client.evaluate(`document.querySelector('[data-cam-gcode-add]')?.click()`)
    await sleep(600)
    const added = await dialogText(client)
    log('cam after add:', added.slice(-500).replace(/\n/g, ' | '))
    record('CAM: G-kods ielādēts', added.includes('12 rindas') && added.includes('8 kustības'), (added.match(/[0-9]+ rindas[^\n]*/) || [''])[0])
    record('CAM: frēzēšanas ceļš uzzīmēts', await client.evaluate(`!!document.querySelector('[data-cam-preview] svg')`), '')

    await client.evaluate(`document.querySelector('[data-cam-simulate]')?.click()`)
    await sleep(1000)
    const sim = await dialogText(client)
    const source = await client.evaluate(`document.querySelector('[role="dialog"] [data-tab-pane="active"] select')?.value || ''`)
    log('simulation text:', sim.slice(0, 420).replace(/\n/g, ' | '))
    record('Simulators: CNC avots un soļi', source === 'cam' && /CNC/.test(sim) && /Pašreizējais solis: [1-9]/.test(sim), `source=${source}`)

    await openTab(client, 'cam')
    const summaryBefore = await client.evaluate(`document.querySelector('[data-cam-nest-summary]')?.textContent || ''`)
    record('CAM nestings: detaļas izkārtotas', summaryBefore.includes('Loksnes:') && summaryBefore.includes('Detaļas:'), summaryBefore)

    await client.evaluate(`document.querySelector('[data-cam-nest-gcode]')?.click()`)
    const gcode = await waitExport('.nc')
    record('CAM nestings: G-kods saglabāts', gcode.contents.includes('G1') && (gcode.contents.includes('Z-') || gcode.contents.includes('Z-3')), gcode.name)
  } finally {
    killApp(port)
    void child
  }
  const failed = results.filter((entry) => !entry.ok)
  log(`cnc-gcode-check: ${results.length - failed.length}/${results.length} passed`)
  if (failed.length) process.exitCode = 1
}

void main()
