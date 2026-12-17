// Browser check for assembly tools: mirror components, magnetic mate,
// flexible component, form/dissolve subassembly, Alt hidden components,
// and the translated commands/dialogs in all eight languages.
// Run: node scripts/e2e/assembly-tools-check.mjs
import { setTimeout as sleep } from 'node:timers/promises'
import { startHarness } from './harness.mjs'
import { log } from './lib.mjs'

const NOISE = /WebGL|ResizeObserver|GPU stall|Electron Security|favicon|Failed to load resource|--localstorage-file/i
const failures = []
const check = (ok, label, detail) => {
  log(`${ok ? 'PASS' : 'FAIL'} ${label}`, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400))
  if (!ok) failures.push(label)
}
const waitFor = async (test, label, timeoutMs = 30000) => {
  const deadline = Date.now() + timeoutMs
  let last
  while (Date.now() < deadline) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(250)
  }
  throw new Error(`timeout: ${label} (last=${JSON.stringify(last)})`)
}

const LABELS = {
  lv: { mirrorComponents: 'Spoguļot komponentus', magneticMate: 'Magnētiskā piesaiste', flexibleComponent: 'Elastīga detaļa', formSubassembly: 'Veidot apakšmontāžu', dissolveSubassembly: 'Izšķīdināt apakšmontāžu', altHiddenFaces: 'Alt: slēpt komponentu', mirrorTitle: 'Spoguļot komponentus', formTitle: 'Veidot apakšmontāžu' },
  en: { mirrorComponents: 'Mirror components', magneticMate: 'Magnetic mate', flexibleComponent: 'Flexible component', formSubassembly: 'Form subassembly', dissolveSubassembly: 'Dissolve subassembly', altHiddenFaces: 'Alt: hide component', mirrorTitle: 'Mirror components', formTitle: 'Form subassembly' },
  ru: { mirrorComponents: 'Отразить компоненты', magneticMate: 'Магнитная привязка', flexibleComponent: 'Гибкий компонент', formSubassembly: 'Создать подсборку', dissolveSubassembly: 'Расформировать подсборку', altHiddenFaces: 'Alt: скрыть компонент', mirrorTitle: 'Отразить компоненты', formTitle: 'Создать подсборку' },
  de: { mirrorComponents: 'Komponenten spiegeln', magneticMate: 'Magnetische Verknüpfung', flexibleComponent: 'Flexibles Bauteil', formSubassembly: 'Unterbaugruppe bilden', dissolveSubassembly: 'Unterbaugruppe auflösen', altHiddenFaces: 'Alt: Bauteil ausblenden', mirrorTitle: 'Komponenten spiegeln', formTitle: 'Unterbaugruppe bilden' },
  uk: { mirrorComponents: 'Дзеркалити компоненти', magneticMate: 'Магнітна прив’язка', flexibleComponent: 'Гнучкий компонент', formSubassembly: 'Створити підскладання', dissolveSubassembly: 'Розформувати підскладання', altHiddenFaces: 'Alt: приховати компонент', mirrorTitle: 'Дзеркалити компоненти', formTitle: 'Створити підскладання' },
  lt: { mirrorComponents: 'Atspindėti komponentus', magneticMate: 'Magnetinė jungtis', flexibleComponent: 'Lankstus komponentas', formSubassembly: 'Sudaryti subkomplektą', dissolveSubassembly: 'Išsklaidyti subkomplektą', altHiddenFaces: 'Alt: paslėpti komponentą', mirrorTitle: 'Atspindėti komponentus', formTitle: 'Sudaryti subkomplektą' },
  et: { mirrorComponents: 'Peegelda komponendid', magneticMate: 'Magnetühendus', flexibleComponent: 'Paindlik komponent', formSubassembly: 'Moodusta alakoost', dissolveSubassembly: 'Hajuta alakoost', altHiddenFaces: 'Alt: peida komponent', mirrorTitle: 'Peegelda komponendid', formTitle: 'Alakoostu moodustamine' },
  kk: { mirrorComponents: 'Компоненттерді айнаға түсіру', magneticMate: 'Магниттік байланыс', flexibleComponent: 'Икемді компонент', formSubassembly: 'Ішкі жиынтық құру', dissolveSubassembly: 'Ішкі жиынтықты тарату', altHiddenFaces: 'Alt: компонентті жасыру', mirrorTitle: 'Компоненттерді айнаға түсіру', formTitle: 'Ішкі жиынтық құру' },
}

let harness
try {
  harness = await startHarness({ prefix: 'symcad-assembly-tools' })
  const { client } = harness

  const setLanguage = async (language) => {
    await client.evaluate(`(() => {
      try {
        const raw = localStorage.getItem('symcad-settings')
        const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
        parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
        localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      } catch { /* ignore */ }
      localStorage.setItem('symcad-language', ${JSON.stringify(language)})
      return true
    })()`)
    await client.evaluate('location.reload()')
    await sleep(800)
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && (Boolean(document.querySelector('.start-card.primary')) || Boolean(document.querySelector('.workspace-tab[data-tab=\"insert\"]')))"), `app ready ${language}`, 45000)
    await client.evaluate("(() => { document.querySelector('.start-card.primary')?.click(); return true })()")
    await waitFor(async () => await client.evaluate("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"insert\"]'))"), 'workspace', 30000)
    await sleep(300)
  }

  const openDemo = async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await client.evaluate("(() => { window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad'); return true })()")
      const deadline = Date.now() + 12000
      while (Date.now() < deadline) {
        if ((await client.evaluate("document.querySelectorAll('.tree-mesh[data-mesh-id]').length")) >= 2) {
          await sleep(600)
          return
        }
        await sleep(300)
      }
    }
    throw new Error('timeout: demo bodies')
  }

  const tab = async (key) => {
    await client.evaluate(`(() => { document.querySelector('.workspace-tab[data-tab="${key}"]')?.click(); return true })()`)
    await sleep(300)
  }

  const clickCommand = async (key) => {
    const ok = await client.evaluate(`(() => { const b = document.querySelector('[data-command="${key}"]'); if (!b) return false; b.click(); return true })()`)
    if (!ok) throw new Error(`ribbon command not found: ${key}`)
    await sleep(300)
  }

  const selectMesh = async (id) => {
    await client.evaluate(`(() => { document.querySelector('.tree-mesh[data-mesh-id="${id}"] .tree-mesh-name')?.click(); return true })()`)
    await sleep(250)
  }

  const debugMeshes = async () => client.evaluate(`(() => {
    const state = window.symcadDebugState()
    return state.filter((entry) => entry && typeof entry === 'object' && 'id' in entry && 'geometry' in entry === false).map((mesh) => ({
      id: mesh.id, name: mesh.name, position: mesh.position, rotation: mesh.rotation, scale: mesh.scale, assemblyInfo: mesh.assemblyInfo ?? null,
    }))
  })()`)

  const setInput = async (selector, value) => {
    const ok = await client.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(el, ${JSON.stringify(value)})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    if (!ok) throw new Error(`input not found: ${selector}`)
    await sleep(200)
  }

  await setLanguage('lv')
  await client.evaluate(`(() => {
    window.__asmErrors = []
    const push = (value) => window.__asmErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push((event.reason && (event.reason.stack || event.reason.message)) || event.reason))
    return true
  })()`)

  // ── 1. Insert tab commands in Latvian ─────────────────────────────────────
  await openDemo()
  await tab('insert')
  const titles = await client.evaluate(`(() => {
    const keys = ['mirrorComponents', 'magneticMate', 'flexibleComponent', 'formSubassembly', 'dissolveSubassembly', 'altHiddenFaces']
    return Object.fromEntries(keys.map((key) => [key, document.querySelector('[data-command="' + key + '"]')?.getAttribute('title') || '']))
  })()`)
  const expectedLv = LABELS.lv
  const titleMismatch = Object.fromEntries(Object.keys(expectedLv).filter((key) => key in titles && titles[key] !== expectedLv[key]).map((key) => [key, { got: titles[key], want: expectedLv[key], gotLen: titles[key].length, wantLen: expectedLv[key].length }]))
  check(
    Object.keys(titleMismatch).length === 0,
    'Insert tab shows all six assembly commands in Latvian',
    Object.keys(titleMismatch).length ? titleMismatch : titles,
  )

  // ── 2. Mirror components ──────────────────────────────────────────────────
  let meshes = await debugMeshes()
  check(meshes.length >= 2, 'Demo assembly has components to test with', { count: meshes.length })
  const sourceId = meshes[0].id
  await selectMesh(sourceId)
  await clickCommand('mirrorComponents')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"mirror\"]'))"), 'mirror dialog')
  const mirrorDialogTitle = await client.evaluate("document.querySelector('[data-assembly-dialog=\"mirror\"] header strong')?.textContent || ''")
  check(mirrorDialogTitle === LABELS.lv.mirrorTitle, 'Mirror dialog title in Latvian', mirrorDialogTitle)
  await client.evaluate("(() => { document.querySelector('[data-mirror-axis=\"x\"]')?.click(); return true })()")
  await sleep(150)
  await client.evaluate("(() => { document.querySelector('[data-assembly-apply]')?.click(); return true })()")
  await waitFor(async () => (await debugMeshes()).length === meshes.length + 1, 'mirrored copy')
  const afterMirror = await debugMeshes()
  const source = afterMirror.find((mesh) => mesh.id === sourceId)
  const copy = afterMirror.find((mesh) => mesh.id !== sourceId && !meshes.some((entry) => entry.id === mesh.id))
  check(Boolean(copy), 'Mirror creates a new component', { count: afterMirror.length })
  check(
    copy && copy.position[0] === -source.position[0] && copy.position[1] === source.position[1] && copy.scale[0] === -source.scale[0] && copy.name.includes('spogulis'),
    'Mirrored copy is reflected across the X plane',
    { source: { position: source?.position, scale: source?.scale }, copy: { position: copy?.position, scale: copy?.scale, name: copy?.name } },
  )

  // ── 3. Magnetic mate ──────────────────────────────────────────────────────
  meshes = afterMirror
  const mateSourceId = meshes[1].id
  const beforeMate = meshes[1]
  await selectMesh(mateSourceId)
  await clickCommand('magneticMate')
  await waitFor(async () => await client.evaluate(`Boolean(document.querySelector('.tree-mesh[data-mesh-id="${mateSourceId}"][data-magnetic-target]'))`), 'magnetic target')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-mate-mode]'))"), 'mate mode banner')
  const afterMate = (await debugMeshes()).find((mesh) => mesh.id === mateSourceId)
  const targetId = await client.evaluate(`document.querySelector('.tree-mesh[data-mesh-id="${mateSourceId}"]')?.getAttribute('data-magnetic-target') || ''`)
  check(Boolean(targetId) && targetId !== mateSourceId && meshes.some((mesh) => mesh.id === targetId), 'Magnetic mate links to another component', { targetId })
  check(JSON.stringify(afterMate.position) !== JSON.stringify(beforeMate.position), 'Magnetic mate moves the component to the target', { before: beforeMate.position, after: afterMate.position })
  const mateMarker = await client.evaluate(`Boolean(document.querySelector('.tree-mesh[data-mesh-id="${mateSourceId}"] [data-magnetic-marker]'))`)
  check(mateMarker, 'Magnetic mate shows a marker in the tree', mateMarker)

  // ── 4. Alt hidden components (Alt hide, Shift+Alt show, Esc restore) ──────
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-alt-hidden=\"true\"]').length")) === 1, 'alt hidden face')
  const hiddenId = await client.evaluate("document.querySelector('.tree-mesh[data-alt-hidden=\"true\"]')?.getAttribute('data-mesh-id') || ''")
  check(hiddenId === mateSourceId, 'Alt hides the selected component face in mate mode', hiddenId)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', shiftKey: true, bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-alt-hidden=\"true\"]').length")) === 0, 'shift+alt restores face')
  check(true, 'Shift+Alt shows the hidden face again')
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh[data-alt-hidden=\"true\"]').length")) === 1, 'alt hide again')
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-mate-mode]'))")), 'esc exits mate mode')
  const leftoverHidden = await client.evaluate("document.querySelectorAll('.tree-mesh[data-alt-hidden=\"true\"]').length")
  check(leftoverHidden === 0, 'Esc restores all faces and closes mate mode', leftoverHidden)

  // ── 5. Flexible component ─────────────────────────────────────────────────
  await selectMesh(sourceId)
  await clickCommand('flexibleComponent')
  await waitFor(async () => await client.evaluate(`document.querySelector('.tree-mesh[data-mesh-id="${sourceId}"]')?.getAttribute('data-flexible') === 'true'`), 'flexible on')
  const flexMarker = await client.evaluate(`Boolean(document.querySelector('.tree-mesh[data-mesh-id="${sourceId}"] [data-flex-marker]'))`)
  check(flexMarker, 'Flexible component is marked in the tree', flexMarker)
  await clickCommand('flexibleComponent')
  await waitFor(async () => await client.evaluate(`!document.querySelector('.tree-mesh[data-mesh-id="${sourceId}"]')?.hasAttribute('data-flexible')`), 'flexible off')
  check(true, 'Flexible component toggles off again')

  // ── 6. Form subassembly, then dissolve it ─────────────────────────────────
  const firstId = afterMirror[0].id
  const secondId = afterMirror[1].id
  await selectMesh(firstId)
  await clickCommand('formSubassembly')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"subassembly\"]'))"), 'subassembly dialog')
  const formTitle = await client.evaluate("document.querySelector('[data-assembly-dialog=\"subassembly\"] header strong')?.textContent || ''")
  check(formTitle === LABELS.lv.formTitle, 'Subassembly dialog title in Latvian', formTitle)
  const presetChecked = await client.evaluate(`document.querySelector('[data-sub-part="${firstId}"] input')?.checked === true`)
  check(presetChecked, 'The selected component is pre-ticked in the subassembly dialog', presetChecked)
  await client.evaluate(`(() => { document.querySelector('[data-sub-part="${secondId}"] input')?.click(); return true })()`)
  await sleep(150)
  await setInput('[data-sub-name]', 'Testa apakšmontāža')
  await client.evaluate("(() => { document.querySelector('[data-assembly-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog]'))")), 'subassembly applied')
  const subRow = await client.evaluate("(() => { const row = document.querySelector('[data-subassembly-id]'); return { id: row?.getAttribute('data-subassembly-id') || '', name: row?.getAttribute('data-subassembly-name') || '', members: document.querySelectorAll('.tree-subassembly-member').length } })()")
  const formed = await debugMeshes()
  const subFirst = formed.find((mesh) => mesh.id === firstId)?.assemblyInfo?.subassembly
  const subSecond = formed.find((mesh) => mesh.id === secondId)?.assemblyInfo?.subassembly
  check(Boolean(subRow.id) && subRow.name === 'Testa apakšmontāža' && subRow.members === 2, 'Form subassembly groups the chosen components', subRow)
  check(Boolean(subFirst?.id) && subFirst?.id === subSecond?.id && subFirst?.name === 'Testa apakšmontāža', 'Subassembly is stored on both components', { subFirst, subSecond })

  await clickCommand('dissolveSubassembly')
  await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"dissolve\"]'))"), 'dissolve dialog')
  const dissolveTitle = await client.evaluate("document.querySelector('[data-assembly-dialog=\"dissolve\"] header strong')?.textContent || ''")
  check(dissolveTitle === 'Izšķīdināt apakšmontāžu', 'Dissolve dialog title in Latvian', dissolveTitle)
  const preDissolveChecked = await client.evaluate(`document.querySelector('[data-sub-dissolve="${subRow.id}"] input')?.checked === true`)
  check(preDissolveChecked, 'The selected subassembly is pre-ticked in the dissolve dialog', preDissolveChecked)
  if (!preDissolveChecked) await client.evaluate(`(() => { document.querySelector('[data-sub-dissolve="${subRow.id}"] input')?.click(); return true })()`)
  await sleep(150)
  await client.evaluate("(() => { document.querySelector('[data-assembly-apply]')?.click(); return true })()")
  await waitFor(async () => !(await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog]'))")), 'dissolve applied')
  const dissolvedState = await debugMeshes()
  const remainingRow = await client.evaluate("document.querySelectorAll('[data-subassembly-id]').length")
  const stillSubbed = dissolvedState.some((mesh) => mesh.assemblyInfo?.subassembly)
  check(remainingRow === 0 && !stillSubbed, 'Dissolve removes the subassembly from the assembly and its components', { remainingRow, stillSubbed })

  // ── 7. All eight languages: commands and dialog titles ────────────────────
  for (const [language, expected] of Object.entries(LABELS)) {
    await setLanguage(language)
    await openDemo()
    await tab('insert')
    const seen = await client.evaluate(`(() => {
      const keys = ['mirrorComponents', 'magneticMate', 'flexibleComponent', 'formSubassembly', 'dissolveSubassembly', 'altHiddenFaces']
      return Object.fromEntries(keys.map((key) => [key, document.querySelector('[data-command="' + key + '"]')?.getAttribute('title') || '']))
    })()`)
    check(Object.keys(seen).every((key) => seen[key] === expected[key]), `Assembly commands in ${language}`, seen)
    const firstRow = await client.evaluate("document.querySelector('.tree-mesh[data-mesh-id] .tree-mesh-name') && document.querySelector('.tree-mesh[data-mesh-id]')?.getAttribute('data-mesh-id') || ''")
    await selectMesh(firstRow)
    await clickCommand('formSubassembly')
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"subassembly\"]'))"), `form dialog ${language}`)
    const formText = await client.evaluate("document.querySelector('[data-assembly-dialog=\"subassembly\"] header strong')?.textContent || ''")
    await client.evaluate("(() => { document.querySelector('[data-assembly-dialog] header button')?.click(); return true })()")
    await sleep(250)
    await clickCommand('mirrorComponents')
    await waitFor(async () => await client.evaluate("Boolean(document.querySelector('[data-assembly-dialog=\"mirror\"]'))"), `mirror dialog ${language}`)
    const mirrorText = await client.evaluate("document.querySelector('[data-assembly-dialog=\"mirror\"] header strong')?.textContent || ''")
    const rawKeys = await client.evaluate(`(() => {
      const text = document.querySelector('[data-assembly-dialog]')?.innerText || ''
      return (text.match(/\\basm_[a-z_]+/g) || []).slice(0, 5)
    })()`)
    check(formText === expected.formTitle && mirrorText === expected.mirrorTitle && rawKeys.length === 0, `Assembly dialogs in ${language}`, { formText, mirrorText, rawKeys })
    await client.evaluate("(() => { document.querySelector('[data-assembly-dialog] header button')?.click(); return true })()")
    await sleep(200)
  }

  const errors = (await client.evaluate('(window.__asmErrors || []).slice()')).filter((message) => !NOISE.test(message))
  check(errors.length === 0, 'No browser errors during the run', errors.slice(0, 5))
  log(`\n${failures.length === 0 ? 'ALL CHECKS PASSED' : `FAILED: ${failures.join(' | ')}`}`)
  harness.close()
  process.exit(failures.length ? 1 : 0)
} catch (error) {
  log('ERROR', error?.stack || String(error))
  try { harness?.close() } catch { /* ignore */ }
  process.exit(1)
}
