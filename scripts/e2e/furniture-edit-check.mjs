import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'
import { join } from 'node:path'

/**
 * Drives the editing workflow the way a joiner does: open a catalogue model,
 * change the carcass material, change a size, edit edge banding and a part
 * material, add every kind of hole and milling, rebuild the 3D body, split the
 * piece, save it to the library and load the samples back.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12500 + (process.pid % 400))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const checks = []
const record = (name, ok, detail = '') => {
  checks.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` ${detail}` : ''}`)
}

const main = async () => {
  const { child, client } = await launch(port, 'furniture-edit')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog', 30000)
    await sleep(500)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(600)

    const errors = async () => client.evaluate(`(() => (window.__editErrors || []).slice())()`)
    await client.evaluate(`(() => {
      window.__editErrors = []
      const push = (value) => { const text = String(value).replace(/\\s+/g, ' ').slice(0, 300); window.__editErrors.push(text) }
      const original = console.error
      console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
      window.addEventListener('error', (event) => push(event.message))
      window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
      return true
    })()`)

    const setValue = async (selector, value) => client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const select = el.tagName === 'SELECT'
      const proto = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
      if (el.type === 'checkbox') { el.click(); return true }
      setter.call(el, ${JSON.stringify(String(value))})
      el.dispatchEvent(new Event(select ? 'change' : 'input', { bubbles: true }))
      return true
    })()`)

    // 1. Open an everyday base unit from the catalogue.
    await client.evaluate(`window.__x = 0`)
    const opened = await client.evaluate(`(() => {
      const row = document.querySelector('[data-catalog-open-row="base-cabinet"]')
      if (!row) return false
      row.click()
      return true
    })()`)
    record('Atver kataloga modeli (pamatkorpus 600)', opened, '')
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'inspect', 20000)
    const initial = await client.evaluate(`(() => ({
      parts: document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length,
      material: document.querySelector('[data-project-material]')?.value || '',
      doorMaterial: document.querySelector('[data-project-door-material]')?.value || '',
      worktopMaterial: document.querySelector('[data-project-worktop-material]')?.value || '',
      finish: document.querySelector('[data-furniture-catalog]')?.innerText || '',
      materialOptions: document.querySelectorAll('[data-project-material] option').length,
    }))()`)
    record('Materiālu izvēles ir pieejamas', initial.material === 'melamine' && initial.doorMaterial === 'highGlossMdf' && initial.worktopMaterial === 'laminateWorktop' && initial.materialOptions >= 20, JSON.stringify({ m: initial.material, d: initial.doorMaterial, w: initial.worktopMaterial, options: initial.materialOptions }))
    record('Kataloga rindā redzama apdare', /Apdare:/.test(initial.finish), (initial.finish.match(/Apdare:[^\n]*/) || [''])[0])

    // 2. Change the carcass material and rebuild.
    await setValue('[data-project-material]', 'solidOak')
    await sleep(300)
    const cleared = await client.evaluate(`!document.querySelector('[data-furniture-inspect]')`)
    record('Materiāla maiņa notīra veco 3D ķermeni', cleared, '')
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'rebuilt', 25000)
    await sleep(600)
    const rebuilt = await client.evaluate(`(() => ({
      text: document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerText || '',
      material: document.querySelector('[data-project-material]')?.value || '',
    }))()`)
    record('Korpuss pārbūvēts no ozola', rebuilt.material === 'solidOak' && /Ozol/i.test(rebuilt.text), rebuilt.material)

    // 3. Change the size and rebuild.
    await setValue('[data-project-width] input', '900')
    await sleep(300)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'resized', 25000)
    await sleep(700)
    const resized = await client.evaluate(`(() => ({
      width: document.querySelector('[data-project-width] input')?.value || '',
      text: document.querySelector('[role="dialog"] [data-tab-pane="active"]')?.innerText || '',
    }))()`)
    record('Platums mainīts uz 900 un pārbūvēts', resized.width === '900' && /864/.test(resized.text), `width=${resized.width}`)

    // 4. Part editor: every kind of hole and milling can be added.
    await client.evaluate(`document.querySelector('[data-part-editor]')?.scrollIntoView({ block: 'center' })`)
    await sleep(300)
    const partEditor = await client.evaluate(`(() => {
      const card = document.querySelector('[data-part-editor]')
      return {
        card: Boolean(card),
        parts: card ? card.querySelectorAll('[data-part-select] option').length : 0,
        edgeSelects: card ? card.querySelectorAll('select').length : 0,
        material: card?.querySelector('[data-part-material]')?.value || '',
      }
    })()`)
    record('Daļas redaktors atvērts', partEditor.card && partEditor.parts >= 5 && partEditor.edgeSelects >= 6, JSON.stringify(partEditor))

    await setValue('[data-part-material]', 'mdf')
    await sleep(200)
    record('Daļas materiāls maināms', await client.evaluate(`document.querySelector('[data-part-material]')?.value === 'mdf'`), '')

    const kinds = await client.evaluate(`[...document.querySelectorAll('[data-feature-kind] option')].map((option) => option.value)`)
    let added = 0
    for (const kind of kinds) {
      const before = await client.evaluate(`JSON.parse(document.querySelector('[data-part-editor]')?.getAttribute('data-feature-list') || '[]').length`)
      await setValue('[data-feature-kind]', kind)
      await sleep(60)
      await client.evaluate(`document.querySelector('[data-part-add]')?.click()`)
      await sleep(90)
      const after = await client.evaluate(`JSON.parse(document.querySelector('[data-part-editor]')?.getAttribute('data-feature-list') || '[]').length`)
      if (after === before + 1) added += 1
    }
    record('Visi urbumu un frezējumu veidi pievienojami', added === kinds.length, `${added}/${kinds.length}`)

    // 5. Edit the position of the first feature.
    const edited = await client.evaluate(`(() => {
      const card = document.querySelector('[data-part-editor]')
      const row = card?.querySelector('tbody tr')
      const input = row?.querySelector('input[type="number"]')
      if (!input) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, '50')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      return true
    })()`)
    await sleep(250)
    const featureX = await client.evaluate(`(() => {
      const list = JSON.parse(document.querySelector('[data-part-editor]')?.getAttribute('data-feature-list') || '[]')
      return list[0]?.x ?? null
    })()`)
    record('Urbuma X koordināta rediģējama', edited && featureX === 50, `x=${featureX}`)

    // 6. Edge banding and part rebuild.
    const edgeSet = await client.evaluate(`(() => {
      const card = document.querySelector('[data-part-editor]')
      const selects = [...(card?.querySelectorAll('select') || [])].filter((el) => !el.hasAttribute('data-part-select') && !el.hasAttribute('data-feature-kind') && !el.hasAttribute('data-part-material'))
      const edge = selects[0]
      if (!edge) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(edge, '2')
      edge.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(250)
    await client.evaluate(`document.querySelector('[data-part-rebuild]')?.click()`)
    await sleep(1200)
    record('Apmales maiņa un 3D pārbūve bez kļūdām', edgeSet && (await errors()).length === 0, '')

    // 7. Split the piece into machined parts.
    await client.evaluate(`document.querySelector('[data-project-split]')?.click()`)
    await sleep(2500)
    record('Sadalīšana daļās bez kļūdām', (await errors()).length === 0, '')

    // 8. Save the piece to the library and load the samples.
    await setValue('[data-library-name]', 'E2E pārbaudes skapis')
    await sleep(150)
    await client.evaluate(`document.querySelector('[data-project-save]')?.click()`)
    await sleep(600)
    const saved = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-project-library] tbody tr')].map((row) => row.innerText)
      return { rows: rows.length, named: rows.some((text) => text.includes('E2E pārbaudes skapis')) }
    })()`)
    record('Mēbele saglabāta bibliotēkā', saved.named, `${saved.rows} rows`)
    await client.evaluate(`document.querySelector('[data-library-samples]')?.click()`)
    await sleep(800)
    const samples = await client.evaluate(`(() => ({
      rows: document.querySelectorAll('[data-library-open]').length,
      previews: document.querySelectorAll('[data-project-library] [data-library-preview] svg polygon').length,
    }))()`)
    record('Paraugi pievienoti un uzzīmēti', samples.rows >= 18 && samples.previews >= 18, JSON.stringify(samples))

    // 9. Catalogue search finds a finish too.
    await setValue('[data-catalog-search]', 'ozols')
    await sleep(500)
    const search = await client.evaluate(`(() => ({
      rows: document.querySelectorAll('[data-catalog-select]').length,
      drawings: document.querySelectorAll('[data-catalog-row-preview] svg polygon').length,
      names: [...document.querySelectorAll('[data-catalog-select]')].slice(0, 4).map((button) => button.textContent),
    }))()`)
    record('Kataloga meklēšana pēc apdares', search.rows >= 4 && search.drawings >= search.rows, JSON.stringify(search))

    const remaining = await errors()
    record('Pārlūkā nav kļūdu', remaining.length === 0, remaining.slice(0, 3).join(' | '))
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  const failed = checks.filter((check) => !check.ok)
  log(`${checks.length - failed.length}/${checks.length} checks passed`)
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
