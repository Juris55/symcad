import { existsSync, readFileSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, exitChild, killApp, fillDialog, log, outDir, root } from './lib.mjs'

let savePath = join(outDir, 'fillet-2edges.symcad')
const results = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

/** The fillet command needs a real solid, not the parametric demo plate. */
const createBox = async (client) => {
  // The card above the properties used to show the raw generator id ("box"),
  // so this check looked for that word. It now shows the translated name
  // ("Kaste", "Box", "Quader"...), which is correct; wait for the card to
  // change instead of depending on one language or on the old raw id.
  const before = await client.evaluate("document.querySelector('.object-card')?.innerText || ''")
  await clickText(client, '.workspace-tab', 'cietvielas')
  await sleep(400)
  const box = await clickLabel(client, '^(Kaste|Box)$')
  if (!box.ok) throw new Error(`Box command not found: ${JSON.stringify(box)}`)
  await waitFor(() => client.evaluate("!!document.querySelector('.part-builder-modal')"), 'part builder open')
  await sleep(250)
  await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
  await waitFor(async () => {
    const text = await client.evaluate("document.querySelector('.object-card')?.innerText || ''")
    return !!text && text !== before
  }, 'box created')
  await sleep(500)
}

const clickLabel = (client, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const buttons = [...document.querySelectorAll('button')]
  const hit = buttons.find((b) => re.test(b.getAttribute('aria-label') || '') || re.test(b.getAttribute('title') || ''))
  if (!hit) return { ok: false, labels: buttons.map((b) => b.getAttribute('aria-label')).filter(Boolean).slice(0, 80) }
  if (hit.disabled) return { ok: false, disabled: true, label: hit.getAttribute('aria-label') }
  hit.click()
  return { ok: true, label: hit.getAttribute('aria-label') || hit.getAttribute('title') }
})()`)

const clickText = (client, selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, options: items.map((b) => (b.innerText || '').trim()).slice(0, 12) }
  hit.click()
  return { ok: true }
})()`)

const pressCtrl = (client, key) => client.evaluate(`(() => {
  document.activeElement && document.activeElement.blur && document.activeElement.blur()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, ctrlKey: true, bubbles: true }))
  return true
})()`)

const probe = (client) => client.evaluate(`(() => {
  const card = document.querySelector('.object-card')
  const dock = document.querySelector('.solid-feature-dock')
  return {
    card: card ? card.innerText.replace(/\\s+/g, ' ').trim() : null,
    dock: !!dock,
    edges: document.querySelectorAll('.solid-feature-edge').length,
    picked: document.querySelectorAll('.solid-feature-edge.on').length,
    sizes: [...document.querySelectorAll('.solid-feature-edge-sizes input')].map((i) => i.value),
    toast: [...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText.trim()).slice(-2),
    body: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 220),
  }
})()`)

const vertices = (text) => {
  const match = /(\d[\d\s]*)\s*(virsot|vertex|vert)/i.exec(text || '')
  return match ? Number(match[1].replace(/\s/g, '')) : null
}

const setSize = (client, value) => client.evaluate(`(() => {
  const dock = document.querySelector('.solid-feature-dock')
  if (!dock) return { ok: false, reason: 'no dock' }
  const fields = [...dock.querySelectorAll('label.solid-feature-field')].filter((label) => !label.classList.contains('solid-feature-edge-size'))
  const field = fields.find((label) => /rādius|radius|izmēr|size|attālum|distance/i.test(label.innerText || ''))
  const input = field && field.querySelector('input')
  if (!input) return { ok: false, labels: fields.map((f) => f.innerText.trim()) }
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return { ok: true, value: input.value }
})()`)

async function savePhase(port) {
  const { child, client } = await launch(port, 'run1')
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  // Clicking ribbon buttons through the start screen works in the DOM, but a
  // real user leaves the launch screen first. Do the same so the test covers
  // the same state a person sees.
  await client.evaluate("document.querySelector('.start-back')?.click()")
  await sleep(500)
  await createBox(client)
  log('start state', JSON.stringify(await probe(client)))

  const initial = await probe(client)
  record('Sākuma detaļa ielādēta', !!initial.card, String(initial.card))
  const tab = await clickText(client, '.workspace-tab', 'cietvielas')
  log('solid tab', JSON.stringify(tab))
  await waitFor(() => client.evaluate("[...document.querySelectorAll('button[aria-label]')].some((b) => /^(noapaļot|fillet)$/i.test(b.getAttribute('aria-label')))"), 'solid ribbon visible')

  const fillet = await clickLabel(client, '^(noapaļot|fillet)$')
  log('fillet command', JSON.stringify(fillet).slice(0, 400))
  await waitFor(() => client.evaluate("!!document.querySelector('.solid-feature-dock')"), 'fillet dock open')
  const opened = await probe(client)
  log('fillet edges', opened.edges, 'picked', opened.picked)
  record('Noapaļot panelis atvērts ar malām', opened.edges > 0, `${opened.edges} malas`)

  // The dialog must NOT pre-pick an edge any more: picking the wrong edge and
  // cutting it immediately was the complaint. Choose two edges explicitly.
  const selectedAtOpen = await client.evaluate("document.querySelectorAll('.solid-feature-edge.on').length")
  record('Noapaļot panelis atver bez automātiskas malas atlases', selectedAtOpen === 0, `${selectedAtOpen} automātiski atlasītas`)
  await client.evaluate("document.querySelectorAll('.solid-feature-edge')[0]?.click()")
  await sleep(250)
  await client.evaluate("document.querySelectorAll('.solid-feature-edge')[1]?.click()")
  await sleep(250)
  const picks = await probe(client)
  log('pick two edges', JSON.stringify({ picked: picks.picked, sizes: picks.sizes }))
  const sized = await setSize(client, 10)
  log('size 10', JSON.stringify(sized))
  await waitFor(async () => (await probe(client)).picked === 2 && (await probe(client)).sizes.length === 2, 'two edges sized')
  const tuned = await probe(client)
  log('picked edges with sizes', JSON.stringify(tuned.sizes))
  record('Divas malas atlasītas', tuned.picked === 2, `${tuned.picked} atlasītas, izmēri ${tuned.sizes.join('/')}`)

  const applied = await client.evaluate("(() => { const b = document.querySelector('.solid-feature-dock .sf-btn.accent'); if (!b) return { ok: false }; b.click(); return { ok: true, label: b.innerText.trim() } })()")
  log('apply', JSON.stringify(applied))
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-dock')")), 'dock closed after apply')
  const afterApply = await probe(client)
  log('after apply', JSON.stringify(afterApply))
  const rounded = vertices(afterApply.card)
  record('Noapaļojums piemērots', (rounded ?? 0) > 100, `${rounded} virsotnes`)

  // The save command asks for a FOLDER and writes the project itself.
  for (const stale of readdirSync(outDir)) {
    if (stale.toLowerCase().endsWith('.symcad')) rmSync(join(outDir, stale), { force: true })
  }
  log('press ctrl+s')
  await pressCtrl(client, 's')
  await waitDialog('Save SymCad document')
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const filled = fillDialog('Save SymCad document', outDir)
    if (filled.status === 0) break
    if (attempt === 2) fillDialog('Save SymCad document', '', ['-Dump'])
    await new Promise((resolve) => setTimeout(resolve, 900))
  }
  const written = await waitFor(() => {
    const saved = readdirSync(outDir).filter((name) => name.toLowerCase().endsWith('.symcad'))
    return saved.length ? join(outDir, saved[0]) : false
  }, 'file written', 30000)
  savePath = written
  if (!existsSync(savePath)) throw new Error('saved project missing')
  log('saved file', readFileSync(savePath, 'utf8').length, 'bytes')
  const raw = JSON.parse(readFileSync(savePath, 'utf8'))
  const mesh = raw.meshes?.[0]
  const buffer = Buffer.from(mesh?.geometry?.position ?? '', 'base64')
  const savedVertices = buffer.length ? buffer.length / 4 / 3 : null
  log('saved doc', JSON.stringify({ format: raw.format, name: raw.name, meshes: raw.meshes?.length, savedVertices, edgeFeature: mesh?.edgeFeature ? { kind: mesh.edgeFeature.kind, edges: mesh.edgeFeature.edges, sizes: mesh.edgeFeature.sizes } : null }))
  record('Fails saglabāts ar īstu dialogu', existsSync(savePath), savePath)
  if (mesh?.edgeFeature) {
    record('Failā ierakstīta malu operācija', mesh.edgeFeature.edges?.length === 2, JSON.stringify(mesh.edgeFeature.sizes))
  }

  const closing = await client.evaluate('(() => { window.close(); return true })()').catch((error) => String(error.message))
  log('close request', closing)
  const code = await exitChild(child)
  record('Lietotne aizvērta', code !== 'timeout', `exit=${code}`)
  return { savedVertices, rounded, savePath }
}

async function openPhase(port, expected) {
  const { child, client } = await launch(port, 'run2')
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await pressCtrl(client, 'n')
  await new Promise((resolve) => setTimeout(resolve, 800))
  const blank = await probe(client)
  log('after ctrl+n', JSON.stringify(blank))
  const freshCount = vertices(blank.card)
  record('Ctrl+N atjauno sākuma dokumentu', freshCount !== expected.rounded, `${freshCount} vs noapaļotā ${expected.rounded}`)

  await pressCtrl(client, 'o')
  await waitDialog('Open SymCad document')
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const filled = fillDialog('Open SymCad document', savePath)
    if (filled.status === 0) break
    await new Promise((resolve) => setTimeout(resolve, 900))
  }
  const loaded = await waitFor(async () => {
    const state = await probe(client)
    return vertices(state.card) ? state : null
  }, 'document restored', 30000)
  log('after open', JSON.stringify(loaded))
  const reopened = vertices(loaded.card)
  record('Fails atvērts ar īstu dialogu', reopened === expected.savedVertices, `${reopened} vs saglabātās ${expected.savedVertices}`)
  record('Noapaļotā detaļa saglabājusies', reopened !== null && reopened > 100, `${reopened} virsotnes`)

  await clickText(client, '.workspace-tab', 'cietvielas')
  await waitFor(() => client.evaluate("[...document.querySelectorAll('button[aria-label]')].some((b) => /^(noapaļot|fillet)$/i.test(b.getAttribute('aria-label')))"), 'solid ribbon visible after open')
  const fillet = await clickLabel(client, '^(noapaļot|fillet)$')
  log('reopen fillet', JSON.stringify(fillet).slice(0, 300))
  await waitFor(() => client.evaluate("!!document.querySelector('.solid-feature-dock')"), 'fillet dock reopened')
  const again = await probe(client)
  log('reopened feature state', JSON.stringify({ edges: again.edges, picked: again.picked, sizes: again.sizes }))
  record('Malu izvēle un izmēri saglabājušies', again.picked === 2, `${again.picked} malas, izmēri ${again.sizes.join('/')}`)

  await client.evaluate("(() => { const b = document.querySelector('.solid-feature-dock .settings-close'); if (b) b.click(); return true })()")
  const closing = await client.evaluate('(() => { window.close(); return true })()').catch((error) => String(error.message))
  log('close request', closing)
  const code = await exitChild(child)
  record('Otrā palaišana aizvērta', code !== 'timeout', `exit=${code}`)
}

if (process.platform !== 'win32') {
  console.error('SymCad E2E drives native Windows file dialogs, so it only runs on Windows.')
  process.exit(2)
}
if (!existsSync(join(root, 'out', 'renderer', 'index.html'))) {
  console.error('No build found in out/. Run `npm run build` first.')
  process.exit(2)
}

const startedAt = Date.now()
const mode = process.argv[2] ?? 'all'
try {
  if (mode === 'explore') {
    const { client, child } = await launch(9350, 'explore')
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
    log('probe', JSON.stringify(await probe(client)))
    log('labels', JSON.stringify(await client.evaluate("[...document.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')).slice(0, 80)")))
    await client.evaluate('window.close()').catch(() => undefined)
    await exitChild(child)
  } else {
    const saved = await savePhase(9333)
    await openPhase(9334, saved)
  }
} catch (error) {
  log('ERROR', error?.stack ?? String(error))
  results.push({ name: 'izpilde', ok: false, detail: String(error?.message ?? error) })
  killApp(9333)
  killApp(9334)
  killApp(9350)
}

const passed = results.filter((entry) => entry.ok).length
const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
const width = Math.max(...results.map((entry) => entry.name.length), 10)
console.log('')
console.log(`SymCad E2E - save, close and open with real file dialogs  (${seconds}s)`)
console.log('='.repeat(24 + width + 20))
for (const entry of results) {
  console.log(`${entry.ok ? 'PASS' : 'FAIL'}  ${entry.name.padEnd(width)}  ${entry.detail}`)
}
console.log('-'.repeat(24 + width + 20))
console.log(`${passed}/${results.length} pārbaudes izturētas · ${results.length - passed} kļūdas · ${existsSync(savePath) ? 'artefakts: ' + savePath : 'artefakts nav izveidots'}`)
console.log(`Žurnāli: ${readdirSync(outDir).join(', ')}`)
process.exit(passed === results.length ? 0 : 1)
