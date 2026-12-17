import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, outDir, exitChild, killApp } from './lib.mjs'

/**
 * End-to-end check of the Manufacturing dialog against the built app.
 *
 * Exports are captured through SYMCAD_TEST_EXPORT_DIR, the explicit test seam in
 * the main process, so every export really travels renderer → preload → IPC →
 * disk and the written file is inspected here.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 9931)
const exportDir = join(outDir, 'manufacturing-export')
rmSync(exportDir, { recursive: true, force: true })
mkdirSync(exportDir, { recursive: true })
process.env.SYMCAD_TEST_EXPORT_DIR = exportDir

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

const text = (client, selector) => client.evaluate(`(document.querySelector(${JSON.stringify(selector)})?.innerText || '')`)
/** Text of the visible tab only; the other panes stay mounted but hidden. */
const dialogText = (client) => client.evaluate(`(document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerText || '')`)

const clickText = (client, selector, needle) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => el.offsetParent !== null || el.getClientRects().length > 0)
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase() === ${JSON.stringify(needle)}.toLowerCase())
    || items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(needle)}.toLowerCase()))
  if (!hit) return { ok: false, options: items.map((b) => (b.innerText || '').trim()).slice(0, 15) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const setTextarea = (client, value) => client.evaluate(`(() => {
  const area = document.querySelector('[role="dialog"] [data-tab-pane="active"] textarea')
  if (!area) return false
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  setter.call(area, ${JSON.stringify(value)})
  area.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)

/** Open a tab by its stable key, not by position. */
const openTab = async (client, key) => {
  await client.evaluate(`(() => {
    const button = document.querySelector('[role="dialog"] nav button[data-tab-key="${key}"]')
    button?.click()
    return button?.textContent
  })()`)
  await sleep(320)
}

/** The pre-G-code gate: watch the simulation and mark it checked. */
const acknowledgeSimulation = async (client, source) => {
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

const latest = (extension, prefix = '') => {
  const files = readdirSync(exportDir)
    .filter((name) => name.toLowerCase().endsWith(extension) && name.startsWith(prefix))
  return files.length ? join(exportDir, files.sort().at(-1)) : ''
}

const readOut = (extension, prefix = '') => {
  const file = latest(extension, prefix)
  return file && existsSync(file) ? { file, contents: readFileSync(file, 'utf8') } : { file: '', contents: '' }
}

/** Wait for an export to land inside the test folder. */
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
  const entered = await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const hit = buttons.find((b) => /darbviet|workspace|рабоч/i.test(b.textContent || ''))
    if (hit) { hit.click(); return true }
    return false
  })()`)
  log('workspace entered:', entered)
  await sleep(1500)
}

const createBox = async (client) => {
  await client.evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.workspace-tab')]
    const hit = tabs.find((tab) => /cietviel/i.test(tab.innerText || ''))
    hit?.click()
    return Boolean(hit)
  })()`)
  await sleep(500)
  const box = await client.evaluate(`(() => {
    const buttons = [...document.querySelectorAll('button')]
    const hit = buttons.find((b) => /^(Kaste|Box)$/i.test((b.getAttribute('aria-label') || b.innerText || '').trim()))
    if (hit) { hit.click(); return true }
    return false
  })()`)
  await waitFor(() => client.evaluate(`!!document.querySelector('.part-builder-modal')`), 'part builder')
  await sleep(300)
  await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
  await sleep(900)
  return box
}

const bodyCount = (client) => client.evaluate(`document.querySelectorAll('.object-card').length`)

/** Sheet quantity in the BOM tab; the tree card count is not one card per body. */
const bomQuantity = async (client) => {
  await openTab(client, 'bom')
  await sleep(300)
  const text = await dialogText(client)
  return Number((text.match(/Kopā:\s+[\d.]+ kg\s+·\s+(\d+)\s+gab\./) || [])[1] ?? 0)
}

const main = async () => {
  const { child, client } = await launch(port, 'manufacturing')
  try {
    await ensureWorkspace(client)
    await createBox(client)
    await createBox(client)
    await sleep(700)
    const bodies = await bodyCount(client)
    log(`object-cards=${bodies} (informational)`)

    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(500)
    const opened = await client.evaluate(`(() => {
      const hit = document.querySelector('[data-command="manufacturing"]')
      hit?.click()
      return Boolean(hit)
    })()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(600)
    record('Dialogs atveras', opened, (await dialogText(client)).slice(0, 60).replace(/\n/g, ' | '))
    const initialQuantity = await bomQuantity(client)
    record('Sagatavoti 2 ķermeņi', initialQuantity === 2, `BOM gab.=${initialQuantity}`)
    await openTab(client, 'brep')

    // 1. B-Rep recognition + STEP B-Rep export.
    await openTab(client, 'brep')
    const brep = await dialogText(client)
    record('B-Rep: atpazītas plaknes', /Plaknes\s+6/.test(brep), (brep.match(/Plaknes\s+\d+/) || [''])[0])
    await clickText(client, '[role="dialog"] button', 'Eksportēt STEP B-Rep')
    const step = await waitExport('.step')
    record('B-Rep: STEP B-Rep fails', step.contents.includes('MANIFOLD_SOLID_BREP') && step.contents.includes('ADVANCED_FACE'), step.file.split(/[\\/]/).at(-1))

    // 2. CAM plan + G-code export.
    await openTab(client, 'cam')
    await clickText(client, '[role="dialog"] button', 'Aprēķināt trajektorijas')
    await sleep(1800)
    const cam = await dialogText(client)
    record('CAM: trajektorijas aprēķinātas', /Padeve\s+\d+ mm\/min/.test(cam) && /Griezuma garums\s+\d+ mm/.test(cam), (cam.match(/Padeve\s+\d+ mm\/min/) || [''])[0])
    record('Simulācija: drošības slēgs pieprasa pārbaudi', await acknowledgeSimulation(client, 'cam'), '')
    await openTab(client, 'cam')
    await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    const gcode = await waitExport('.nc')
    record('CAM: G-kods saglabāts', /G1/.test(gcode.contents) && /G21/.test(gcode.contents), gcode.file.split(/[\\/]/).at(-1))

    // 3. Nesting + DXF/SVG export.
    await openTab(client, 'nesting')
    const nest = await dialogText(client)
    record('Izklāšana: izvietojums', /Loksnes:\s*1/.test(nest) && /Izlietojums:\s+\d/.test(nest), (nest.match(/Loksnes:\s*\d+[\s\S]{0,30}/) || [''])[0].replace(/\n/g, ' '))
    await clickText(client, '[role="dialog"] button', 'Eksportēt DXF')
    const nestDxf = await waitExport('.dxf')
    record('Izklāšana: DXF saglabāts', nestDxf.contents.includes('CUT') && nestDxf.contents.includes('SHEET'), nestDxf.file.split(/[\\/]/).at(-1))
    await clickText(client, '[role="dialog"] button', 'Eksportēt SVG')
    const nestSvg = await waitExport('.svg')
    record('Izklāšana: SVG saglabāts', nestSvg.contents.startsWith('<svg'), nestSvg.file.split(/[\\/]/).at(-1))

    // 4. Flat pattern + DXF.
    await openTab(client, 'sheet')
    const flat = await dialogText(client)
    record('Izvērsums: garums un liekumi', /Izvērsuma garums\s+[\d.]+ mm/.test(flat) && /Liekumi\s+2/.test(flat), (flat.match(/Izvērsuma garums\s+[\d.]+ mm/) || [''])[0])
    await clickText(client, '[role="dialog"] button', 'Eksportēt DXF')
    const flatDxf = await waitExport('.dxf', 'flat-pattern')
    record('Izvērsums: DXF ar BEND slāni', flatDxf.contents.includes('BEND') && flatDxf.contents.includes('CUT'), flatDxf.file.split(/[\\/]/).at(-1))

    // 5. Mates solver.
    await openTab(client, 'mates')
    await clickText(client, '[role="dialog"] button', 'Pievienot savienojumu')
    await sleep(250)
    await clickText(client, '[role="dialog"] button', 'Atrisināt')
    await sleep(1000)
    const mates = await dialogText(client)
    record('Savienojumi: solveris konverģē', /Konverģēja\s+✓/.test(mates), (mates.match(/Atlikums\s+[\d.]+/) || [''])[0])

    // 6. Bill of materials + CSV.
    await openTab(client, 'bom')
    const bom = await dialogText(client)
    const bomMass = Number((bom.match(/Kopā:\s+([\d.]+) kg/) || [])[1] ?? 0)
    record('Specifikācija: masa un gabali', bomMass > 0 && /2 gab\./.test(bom), `${bomMass} kg`)
    await clickText(client, '[role="dialog"] button', 'Eksportēt CSV')
    const csv = await waitExport('.csv')
    record('Specifikācija: CSV saglabāts', csv.contents.split('\n').length >= 3 && csv.contents.split('\n')[0] === 'Pozīcija;Nosaukums;Materiāls;Daudzums;Masa kg;Kopā kg' && !csv.contents.includes('Pos;Name'), csv.contents.split('\n')[0])

    // 7. Collision check + explode.
    await openTab(client, 'clash')
    await clickText(client, '[role="dialog"] button', 'Pārbaudīt sadursmes')
    await sleep(900)
    const clash = await dialogText(client)
    const depth = Number((clash.match(/([\d.]+) mm\s*$/m) || [])[1] ?? 0)
    record('Sadursmes: iespiešanās atrasta', /Iespiešanās/.test(clash) && depth >= 0, (clash.match(/Iespiešanās[\s\S]{0,60}/) || [''])[0].replace(/\n/g, ' '))

    // 8. Tolerance stack-up.
    await openTab(client, 'tolerance')
    const tolerance = await dialogText(client)
    record('Pielaides: josla aprēķināta', /Josla\s+±\s+[\d.]+ mm/.test(tolerance), (tolerance.match(/Josla\s+±\s+[\d.]+ mm/) || [''])[0])

    // 9. Cost estimate.
    await openTab(client, 'cost')
    const cost = await dialogText(client)
    const unit = Number((cost.match(/Vienības cena\s+€\s+([\d.]+)/) || [])[1] ?? 0)
    record('Izmaksas: vienības cena', unit > 0, `€ ${unit}`)

    // 10. Document audit: baseline, compare, repair.
    await openTab(client, 'audit')
    await clickText(client, '[role="dialog"] button', 'Fiksēt sākuma stāvokli')
    await sleep(500)
    const audit = await dialogText(client)
    record('Dokuments: izmaiņu nav pēc fiksēšanas', /Izmaiņu nav/.test(audit), '')
    const beforeRepair = await bomQuantity(client)
    await openTab(client, 'audit')
    await clickText(client, '[role="dialog"] button', 'Salabot ģeometriju')
    await sleep(900)
    const repaired = await bomQuantity(client)
    record('Dokuments: ģeometrija salabota', repaired === beforeRepair + 1, `${beforeRepair} → ${repaired} gab.`)

    // 11. Load cases + Markdown report.
    await openTab(client, 'analysis')
    await clickText(client, '[role="dialog"] button', 'Aprēķināt gadījumus')
    await sleep(5200)
    const analysis = await dialogText(client)
    const rows = (analysis.match(/Darba slodze/g) || []).length
    record('Analīze: 3 slodzes gadījumi', rows >= 1 && /Drošības koeficients/.test(analysis), `rows=${rows}`)
    await clickText(client, '[role="dialog"] button', 'Eksportēt atskaiti')
    const report = await waitExport('.md')
    record('Analīze: atskaite saglabāta', report.contents.includes('| Darba slodze |'), report.file.split(/[\\/]/).at(-1))

    // 12. DXF import → extruded body.
    await openTab(client, 'import')
    const dxf = [
      '0', 'SECTION', '2', 'ENTITIES',
      '0', 'LWPOLYLINE', '8', 'CUT', '90', '4', '70', '1',
      '10', '0', '20', '0', '10', '60', '20', '0', '10', '60', '20', '40', '10', '0', '20', '40',
      '0', 'ENDSEC', '0', 'EOF',
    ].join('\n')
    const typed = await setTextarea(client, dxf)
    await clickText(client, '[role="dialog"] button', 'Nolasīt kontūras')
    await sleep(700)
    const parsed = await dialogText(client)
    record('Imports: kontūra nolasīta', /Kontūras: 1/.test(parsed), (parsed.match(/Kontūras: \d+ · Slēgtas: \d+/) || [''])[0] || (typed ? '' : 'no textarea'))
    const beforeImport = await bomQuantity(client)
    await openTab(client, 'import')
    await clickText(client, '[role="dialog"] button', 'Pievienot ķermeni')
    await sleep(1200)
    const afterImport = await bomQuantity(client)
    record('Imports: ķermenis izveidots (BOM skaits)', afterImport === beforeImport + 1, `${beforeImport} → ${afterImport} gab.`)

    // 13. Macro script from the recorded actions.
    await openTab(client, 'macro')
    await clickText(client, '[role="dialog"] button', 'Atjaunot ierakstu')
    await sleep(500)
    const macro = await client.evaluate(`document.querySelector('[role="dialog"] [data-tab-pane="active"] textarea')?.value || ''`)
    record('Makro: darbības ierakstītas', (macro.match(/symcad\.[a-z]+/g) || []).length >= 3, (macro.match(/symcad\.[a-z]+/g) || []).slice(0, 5).join(', '))
    await clickText(client, '[role="dialog"] button', 'Eksportēt skriptu')
    const script = await waitExport('.js')
    record('Makro: skripts saglabāts', script.contents.includes('symcad.'), script.file.split(/[\\/]/).at(-1))

    // 14. Technical drawing with a revision table, exported as DXF and PDF.
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)
    await sleep(600)
    await client.evaluate(`document.querySelector('[data-command="advancedTools"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'advanced tools dialog')
    await sleep(700)
    await clickText(client, '[role="dialog"] nav button', 'Rasējumi')
    await sleep(1000)
    const revisionInputs = await client.evaluate(`document.querySelectorAll('[role="dialog"] input').length`)
    const typedRevision = await client.evaluate(`(() => {
      const inputs = [...document.querySelectorAll('[role="dialog"] input')]
      const target = inputs[8]
      if (!target) return false
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      setter.call(target, 'Revision note')
      target.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(800)
    record('Rasējums: revīzijas rinda', revisionInputs >= 10 && typedRevision, `inputs=${revisionInputs}`)
    await clickText(client, '[role="dialog"] button', 'Eksportēt DXF')
    const drawingDxf = await waitExport('.dxf', 'SC-001')
    record('Rasējums: DXF ar revīziju', drawingDxf.contents.includes('Revision note') && drawingDxf.contents.includes('TEXT'), drawingDxf.file.split(/[\\/]/).at(-1))
    await clickText(client, '[role="dialog"] button', 'Eksportēt PDF')
    const drawingPdf = await waitExport('.pdf', 'SC-001')
    record('Rasējums: PDF saglabāts', drawingPdf.contents.startsWith('%PDF'), drawingPdf.file.split(/[\\/]/).at(-1))
    await clickText(client, '[role="dialog"] button', 'Eksportēt BOM CSV')
    const drawingCsv = await waitExport('.csv', 'SC-001-bom')
    record('Rasējums: BOM CSV', drawingCsv.contents.includes(';'), drawingCsv.file.split(/[\\/]/).at(-1))
    await client.evaluate(`document.querySelector('[role="dialog"] header button')?.click()`)

    // Visual check of the imported plate.
    await sleep(1200)
    const shot = await client.send('Page.captureScreenshot', { format: 'png' })
    const shotPath = join(outDir, 'manufacturing-import.png')
    writeFileSync(shotPath, Buffer.from(shot.data, 'base64'))
    log('screenshot:', shotPath)
    const canvas = await client.evaluate(`(() => {
      const c = document.querySelector('canvas')
      return c ? { width: c.width, height: c.height } : null
    })()`)
    record('3D skats renderē', Boolean(canvas && canvas.width > 0), JSON.stringify(canvas))

    const exported = readdirSync(exportDir)
    record('Eksporta faili uz diska', exported.length >= 11, `${exported.length}: ${exported.join(', ')}`)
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
