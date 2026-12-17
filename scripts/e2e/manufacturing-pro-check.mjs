import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, outDir, exitChild, killApp } from './lib.mjs'

/**
 * End-to-end check of the professional manufacturing tabs: furniture joinery
 * with tool changes, laser cutting, professional nesting and the machine
 * settings, driven through the built app and the real export path.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 9941)
const exportDir = join(outDir, 'manufacturing-pro-export')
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
const dialogHtml = (client) => client.evaluate(`(document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerHTML || '')`)

const bomPieces = async (client) => {
  await openTab(client, 'bom')
  const text = await dialogText(client)
  return Number((text.match(/Kopā:\s+[\d.]+ kg\s+·\s+(\d+)\s+gab\./) || [])[1] ?? -1)
}

const clickText = (client, selector, needle) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => el.getClientRects().length > 0)
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase() === ${JSON.stringify(needle)}.toLowerCase())
    || items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(needle)}.toLowerCase()))
  if (!hit) return { ok: false, options: items.map((b) => (b.innerText || '').trim()).slice(0, 20) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const openTab = async (client, key) => {
  const opened = await client.evaluate(`(() => {
    const button = document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(350)
  return opened
}

/** The pre-G-code gate: watch the simulation and mark it checked. */
const acknowledgeSimulation = async (client, source = 'furniture') => {
  await openTab(client, 'simulation')
  await client.evaluate(`(() => {
    const select = document.querySelector('[role="dialog"] [data-tab-pane="active"] select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(source)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(400)
  const clicked = await client.evaluate(`(() => {
    const button = document.querySelector('[data-sim-checked]')
    button?.click()
    return Boolean(button)
  })()`)
  await sleep(300)
  return clicked
}

const setSelect = (client, index, value) => client.evaluate(`(() => {
  const selects = [...document.querySelectorAll('[role="dialog"] [data-tab-pane="active"] select')]
  const element = selects[${index}]
  if (!element) return { ok: false, count: selects.length }
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
  setter.call(element, ${JSON.stringify(value)})
  element.dispatchEvent(new Event('change', { bubbles: true }))
  return { ok: element.value === ${JSON.stringify(value)}, value: element.value, options: [...element.options].map((option) => option.value) }
})()`)

const readOut = (extension, prefix = '') => {
  const files = readdirSync(exportDir).filter((name) => name.toLowerCase().endsWith(extension) && name.startsWith(prefix))
  if (!files.length) return { file: '', contents: '' }
  const file = join(exportDir, files.sort().at(-1))
  return { file, contents: readFileSync(file, 'utf8') }
}

/** Newest file for a prefix: the export path never overwrites, it suffixes. */
const readNewest = (extension, prefix = '') => {
  const files = readdirSync(exportDir)
    .filter((name) => name.toLowerCase().endsWith(extension) && name.startsWith(prefix))
    .map((name) => ({ name, time: statSync(join(exportDir, name)).mtimeMs }))
    .sort((first, second) => second.time - first.time)
  if (!files.length) return { file: '', contents: '' }
  const file = join(exportDir, files[0].name)
  return { file, contents: readFileSync(file, 'utf8') }
}

const waitExport = async (extension, prefix = '', timeoutMs = 12000) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const found = readOut(extension, prefix)
    if (found.contents) return found
    await sleep(250)
  }
  return { file: '', contents: '' }
}

const ensureWorkspace = async (client) => {
  await sleep(1200)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const hit = buttons.find((b) => /darbviet|workspace|рабоч/i.test(b.textContent || ''))
    if (hit) { hit.click(); return true }
    return false
  })()`)
  await sleep(1500)
}

const createBox = async (client) => {
  await client.evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.workspace-tab')]
    tabs.find((tab) => /cietviel/i.test(tab.innerText || ''))?.click()
  })()`)
  await sleep(500)
  await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const hit = buttons.find((b) => /^(Kaste|Box)$/i.test((b.getAttribute('aria-label') || b.innerText || '').trim()))
    hit?.click()
  })()`)
  await waitFor(() => client.evaluate(`!!document.querySelector('.part-builder-modal')`), 'part builder')
  await sleep(300)
  await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
  await sleep(900)
}

const main = async () => {
  const { child, client } = await launch(port, 'manufacturing-pro')
  try {
    await ensureWorkspace(client)
    await createBox(client)
    await createBox(client)
    await sleep(500)

    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(600)

    const tabs = await client.evaluate(`[...document.querySelectorAll('[role="dialog"] nav button')].map((b) => b.dataset.tabKey)`)
    record('Jaunās cilnes ir pieejamas', ['furniture', 'laser', 'settings', 'simulation'].every((key) => tabs.includes(key)), tabs.join(','))
    record('Cilņu skaits', tabs.length === 19, String(tabs.length))

    // 1. Furniture: preset door, complete program with a tool change.
    await openTab(client, 'furniture')
    let furniture = await dialogText(client)
    record('Mēbeles: sagatave un furnitūra', /Skapja sāns/.test(furniture) && /Ēnu kauss Ø35/.test(furniture), (furniture.match(/Ēnu kauss Ø35/) || [''])[0])
    const presetSet = await setSelect(client, 0, 'door')
    await sleep(500)
    record('Mēbeles: durtiņu sagatave izvēlēta', presetSet.ok, JSON.stringify(presetSet.options))
    const built = await clickText(client, '[role="dialog"] button', 'Ģenerēt programmu')
    await sleep(700)
    furniture = await dialogText(client)
    record('Mēbeles: programma aprēķināta', /uzstādījumi/.test(furniture) && /nomaiņas/.test(furniture), built.ok ? '' : JSON.stringify(built.options))
    record('Simulācija: drošības slēgs pieprasa pārbaudi', await acknowledgeSimulation(client), '')
    await openTab(client, 'furniture')
    await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    const doorProgram = await waitExport('.nc', 'door')
    record('Mēbeles: G-kods ar instrumentu nomaiņu',
      /G21/.test(doorProgram.contents) && /M6/.test(doorProgram.contents) && /setup side-front/.test(doorProgram.contents) && /M30/.test(doorProgram.contents),
      doorProgram.file.split(/[\\/]/).at(-1))
    record('Mēbeles: horizontālie urbumi atsevišķā uzstādījumā', /rotate the part/.test(doorProgram.contents), '')

    const beforePart = await bomPieces(client)
    await openTab(client, 'furniture')
    await clickText(client, '[role="dialog"] button', 'Izveidot detaļu 3D')
    await sleep(4000)
    const afterPart = await bomPieces(client)
    record('Mēbeles: detaļa izveidota 3D skatā', afterPart === beforePart + 1, `${beforePart} → ${afterPart} gab.`)
    await openTab(client, 'furniture')

    // 2. Laser: plan, kerf-compensated G-code and engraving.
    await openTab(client, 'laser')
    let laser = await dialogText(client)
    record('Lāzers: presets un parametri', /Jauda, %/.test(laser) && /Tiltiņi/.test(laser), '')
    await setSelect(client, 0, 'plywood')
    await sleep(400)
    await setSelect(client, 1, '6')
    await sleep(400)
    const planned = await clickText(client, '[role="dialog"] button', 'Aprēķināt lāzera darbu')
    await sleep(900)
    laser = await dialogText(client)
    const cutLength = Number((laser.match(/Griešanas garums\s+(\d+) mm/) || [])[1] ?? 0)
    record('Lāzers: griešanas garums aprēķināts', cutLength > 0, `${cutLength} mm${planned.ok ? '' : ` ${JSON.stringify(planned.options)}`}`)
    record('Lāzers: priekšskatījums uzzīmēts', /<svg/.test(await dialogHtml(client)), '')
    await acknowledgeSimulation(client, 'laser')
    await openTab(client, 'laser')
    const laserExport = await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    const laserFile = await waitExport('.nc', 'laser')
    record('Lāzers: GRBL G-kods saglabāts', laserExport.ok && /M4 S\d+/.test(laserFile.contents) && /F\d+/.test(laserFile.contents), laserFile.file.split(/[\\/]/).at(-1))

    await setSelect(client, 2, 'engrave')
    await sleep(400)
    await clickText(client, '[role="dialog"] button', 'Aprēķināt lāzera darbu')
    await sleep(900)
    laser = await dialogText(client)
    const engraveLength = Number((laser.match(/Gravēšanas garums\s+(\d+) mm/) || [])[1] ?? 0)
    record('Lāzers: gravējums ar ēnojumu', engraveLength > cutLength, `${engraveLength} mm`)

    // 2b. A picture for engraving or marking: an SVG logo becomes raster lines.
    const svgLogo = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="white"/><text x="2" y="15" font-family="Arial" font-size="14" fill="black">SC</text></svg>'
    const imported = await client.evaluate(`(() => {
      const input = document.querySelector('[data-laser-image]')
      if (!input) return { ok: false, reason: 'no input' }
      const file = new File([${JSON.stringify(svgLogo)}], 'logo.svg', { type: 'image/svg+xml' })
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true }
    })()`)
    await sleep(1400)
    laser = await dialogText(client)
    record('Lāzers: attēls gravēšanai pievienots', imported.ok && /logo\.svg/.test(laser) && /40 × 20 px/.test(laser), JSON.stringify(imported))
    await clickText(client, '[role="dialog"] button', 'Aprēķināt lāzera darbu')
    await sleep(1200)
    laser = await dialogText(client)
    const pictureLength = Number((laser.match(/Gravēšanas garums\s+(\d+) mm/) || [])[1] ?? 0)
    record('Lāzers: attēls iekļauts gravēšanā', pictureLength > engraveLength, `${engraveLength} → ${pictureLength} mm`)
    record('Lāzers: attēla rindas saskaitītas', /līnijas/.test(laser), '')

    // 3. Professional nesting: sheet library, offcuts and a cut list.
    await openTab(client, 'nesting')
    let nesting = await dialogText(client)
    record('Izklāšana: lokšņu bibliotēka', /Loksnes izmērs/.test(nesting) && /Atgriezumi/.test(nesting), '')
    record('Izklāšana: izlietojums un izmaksa', /Izlietojums:\s*[\d.]+ %/.test(nesting) && /€/.test(nesting), (nesting.match(/Izlietojums:\s*[\d.]+ %/) || [''])[0])
    const cutList = await clickText(client, '[role="dialog"] button', 'Griezumu saraksts')
    const cutListFile = await waitExport('.csv', 'cut-list')
    record('Izklāšana: griezumu saraksts', cutList.ok && /Loksne;Pozīcija;Detaļa/.test(cutListFile.contents) && /Durtiņas/.test(cutListFile.contents), cutListFile.file.split(/[\\/]/).at(-1))
    await clickText(client, '[role="dialog"] button', 'Eksportēt DXF')
    const nestDxf = await waitExport('.dxf', 'nesting')
    record('Izklāšana: DXF ar atgriezumiem', /SHEET/.test(nestDxf.contents) && /OFFCUT/.test(nestDxf.contents), nestDxf.file.split(/[\\/]/).at(-1))
    const sheetChange = await setSelect(client, 0, 's2800x2070')
    await sleep(500)
    nesting = await dialogText(client)
    record('Izklāšana: cita loksne pārrēķināta', sheetChange.ok && /2800 × 2070/.test(nesting), String(sheetChange.value ?? ''))

    // 4. Settings: machine and the tool library.
    await openTab(client, 'settings')
    let settings = await dialogText(client)
    record('Iestatījumi: instrumentu bibliotēka', /T12/.test(settings) && /Ēnu urbis/.test(settings), '')
    record('Iestatījumi: padeves no materiāla', /mm\/min/.test(settings) && /Apgriezieni/.test(settings), '')
    // A previous run may have left a shop tool behind; start from the built-ins.
    await client.evaluate(`(() => {
      for (let guard = 0; guard < 20; guard += 1) {
        const button = document.querySelector('[data-tool-remove]')
        if (!button) break
        button.click()
      }
      return true
    })()`)
    await sleep(300)
    const toolFilled = await client.evaluate(`(() => {
      const setInput = (selector, value) => {
        const element = document.querySelector(selector)
        if (!element) return false
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
        setter.call(element, String(value))
        element.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      }
      return [
        setInput('[data-tool-number]', 21),
        setInput('[data-tool-name]', 'Test Ø10 spiral'),
        setInput('[data-tool-input="diameter"]', 10),
        setInput('[data-tool-input="flutes"]', 3),
        setInput('[data-tool-input="max-depth"]', 8),
        setInput('[data-tool-input="rpm-min"]', 12000),
        setInput('[data-tool-input="rpm-max"]', 22000),
        setInput('[data-tool-input="feed"]', 0.06),
        setInput('[data-tool-input="plunge"]', 0.3),
      ].every(Boolean)
    })()`)
    await sleep(300)
    const toolAdded = await client.evaluate(`(() => {
      const button = document.querySelector('[data-tool-add]')
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(500)
    settings = await dialogText(client)
    record('Iestatījumi: jaunu darbarīku var pievienot', toolFilled && toolAdded && /T21/.test(settings) && /Test Ø10 spiral/.test(settings), '')
    await openTab(client, 'cam')
    const camTools = await client.evaluate(`(() => {
      const select = document.querySelector('[role="dialog"] [data-tab-pane="active"] select')
      return select ? [...select.options].map((option) => option.textContent || '') : []
    })()`)
    record('CAM: jaunais darbarīks ir izvēlnē', camTools.some((name) => name.includes('Test Ø10 spiral')), camTools.slice(-3).join(', '))
    await openTab(client, 'settings')
    const removed = await client.evaluate(`(() => {
      const button = document.querySelector('[data-tool-remove]')
      button?.click()
      return Boolean(button)
    })()`)
    await sleep(400)
    settings = await dialogText(client)
    record('Iestatījumi: darbarīku var noņemt', removed && !/T21/.test(settings), '')
    const toolChange = await setSelect(client, 1, 'manual')
    await sleep(400)
    record('Iestatījumi: manuāla instrumentu nomaiņa', toolChange.ok, String(toolChange.value ?? ''))
    await openTab(client, 'furniture')
    await clickText(client, '[role="dialog"] button', 'Ģenerēt programmu')
    await sleep(500)
    await acknowledgeSimulation(client)
    await openTab(client, 'furniture')
    await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    await sleep(900)
    const manualProgram = readNewest('.nc', 'door')
    record('Mēbeles: manuālā nomaiņa raksta M0', /M0/.test(manualProgram.contents) && !/M6/.test(manualProgram.contents), '')

    // 5. Day theme: the simulation, nesting, flat pattern and laser canvases
    // must turn into white paper, not stay black panels.
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('.avatar-button')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('.settings-nav')`), 'settings dialog')
    await client.evaluate(`document.querySelector('[data-section="appearance"]')?.click()`)
    await sleep(400)
    const lightSet = await client.evaluate(`(() => {
      const hit = [...document.querySelectorAll('[role="dialog"] button')].find((button) => (button.innerText || '').trim() === 'Gaiša')
      hit?.click()
      return Boolean(hit)
    })()`)
    await sleep(600)
    await client.evaluate(`document.querySelector('[role="dialog"] button[aria-label="Gatavs"]')?.click()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"] nav button[data-tab-key="simulation"]')`), 'manufacturing dialog again')
    await sleep(500)
    const dayPane = async (tab) => {
      await openTab(client, tab)
      await sleep(500)
      return dialogHtml(client)
    }
    const simulationHtml = await dayPane('simulation')
    record('Dienas režīms: simulācija uz balta fona', lightSet && !simulationHtml.includes('#0b1220') && simulationHtml.includes('background:#f8fafc'), '')
    const nestingHtml = await dayPane('nesting')
    record('Dienas režīms: izklāšanas loksne balta', !nestingHtml.includes('#0b1220') && nestingHtml.includes('fill="#ffffff"'), '')
    const sheetHtml = await dayPane('sheet')
    record('Dienas režīms: izvērsums uz balta fona', !sheetHtml.includes('#0b1220') && sheetHtml.includes('background:#f8fafc'), '')
    await openTab(client, 'laser')
    await clickText(client, '[role="dialog"] button', 'Aprēķināt lāzera darbu')
    await sleep(1000)
    const laserHtml = await dialogHtml(client)
    record('Dienas režīms: lāzera logs uz balta fona', !laserHtml.includes('#0b1220') && laserHtml.includes('background:#f8fafc') && laserHtml.includes('#dc2626'), '')
    await client.evaluate(`(() => {
      document.querySelector('[role="dialog"] header button')?.click()
      return true
    })()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('.avatar-button')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('.settings-nav')`), 'settings dialog again')
    await client.evaluate(`document.querySelector('[data-section="appearance"]')?.click()`)
    await sleep(400)
    await client.evaluate(`(() => {
      const hit = [...document.querySelectorAll('[role="dialog"] button')].find((button) => (button.innerText || '').trim() === 'Tumša')
      hit?.click()
    })()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[role="dialog"] button[aria-label="Gatavs"]')?.click()`)
    await sleep(400)

    const screenshot = await client.evaluate(`!!document.querySelector('canvas')`)
    record('3D skats dzīvs pēc darbībām', screenshot, '')

    const exported = readdirSync(exportDir)
    record('Eksporta faili uz diska', exported.length >= 4 && existsSync(join(exportDir, exported[0])), exported.join(', '))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }

  const failed = results.filter((entry) => !entry.ok)
  log(`\n${results.length - failed.length}/${results.length} checks passed`)
  for (const entry of failed) log('FAILED:', entry.name, entry.detail)
  process.exitCode = failed.length ? 1 : 0
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
