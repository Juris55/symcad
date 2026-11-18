import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'

const port = Number(process.argv[2] ?? 9379)
const shotsDir = join(root, 'docs', 'screenshots')
mkdirSync(shotsDir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok, note })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${note === undefined ? '' : JSON.stringify(note).slice(0, 300)}`)
}

const shot = async (name) => {
  await sleep(350)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(shotsDir, name), Buffer.from(result.data, 'base64'))
  log(`shot ${name}`)
}

const clickCommand = (text) => client.evaluate(`(() => {
  const buttons = [...document.querySelectorAll('.su-commandbar-button')]
  const target = ${JSON.stringify(text)}.toLowerCase()
  const hit = buttons.find((b) => (b.innerText || '').trim().toLowerCase().includes(target))
  if (!hit) return { ok: false }
  hit.click()
  return { ok: true, label: (hit.innerText || hit.title || '').trim() }
})()`)

const clickText = (selector, text) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})]
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(text)}.toLowerCase()))
  if (!hit) return { ok: false, seen: items.map((b) => (b.innerText || '').trim()).slice(0, 30) }
  hit.click()
  return { ok: true, label: (hit.innerText || '').trim() }
})()`)

const meshCount = async () => {
  const raw = await client.evaluate("(() => document.querySelector('.su-commandbar-note')?.innerText ?? '0')()")
  return Number(raw) || 0
}

const selectMesh = async (index = 0) => client.evaluate(`(() => {
  const rows = [...document.querySelectorAll('.tree-mesh .tree-mesh-name')]
  const hit = rows[${index}] ?? rows[rows.length - 1]
  if (!hit) return false
  hit.click()
  return true
})()`)

/** Vertex count shown by the properties card for the selected mesh. */
const verts = async () => {
  await selectMesh(0)
  await sleep(250)
  const text = await client.evaluate("(() => document.querySelector('.object-card')?.innerText ?? '')()")
  const match = /(\d+)\s*Virsotnes/i.exec(text)
  return match ? Number(match[1]) : 0
}

const undoSynthetic = async () => {
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, bubbles: true, cancelable: true })); return true })()")
  await sleep(800)
}

const ensureSolidTab = async () => {
  await client.evaluate(`(() => {
    const tabs = [...document.querySelectorAll('.workspace-tab')]
    const hit = tabs.find((t) => /cietvielas|solid/i.test(t.innerText))
    hit?.click()
    return !!hit
  })()`)
  await sleep(350)
}

const createGenerated = async (label) => {
  const open = await clickCommand(label)
  if (!open.ok) return { ok: false, note: open }
  await waitFor(async () => client.evaluate("!!document.querySelector('.part-builder-modal')"), `${label} builder`, 20000)
  await sleep(250)
  const created = await clickText('.part-builder-modal button', 'izveidot')
  if (!created.ok) return { ok: false, note: created }
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), `${label} builder closed`, 20000)
  await sleep(900)
  return { ok: true }
}

const ensureBaseBox = async () => {
  if ((await meshCount()) > 0) return true
  const box = await createGenerated('Kaste')
  await sleep(400)
  return box.ok && (await meshCount()) > 0
}

const pickViewportPoint = async (fx, fy) => {
  const rect = await client.evaluate("(() => { const el = document.querySelector('.viewport'); const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()")
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(600)
}

const applyFeature = async (label, deform = false) => {
  await selectMesh(0)
  const beforeVerts = await verts()
  const open = await clickCommand(label)
  if (!open.ok) return { ok: false, note: open }
  await waitFor(async () => client.evaluate("!!document.querySelector('.solid-feature-layer')"), `${label} dialog`, 15000).catch(() => null)
  await sleep(500)
  // Fillet/chamfer stay disabled until an edge is picked; the dialog lists the
  // detected edges as rows (the old script just clicked Apply and nothing ran).
  let edgePicked = true
  if (label === 'Noapaļot' || label === 'Šķautņot') {
    edgePicked = await client.evaluate("(() => { const row = [...document.querySelectorAll('.solid-feature-edge')].find((el) => el.offsetParent); row?.click(); return Boolean(row) })()")
    await sleep(800)
  }
  // A hole is placed on a picked face; without the face click the dialog has
  // nothing to cut even though Apply looks active.
  if (label === 'Caurums') await pickViewportPoint(0.5, 0.46)
  const apply = await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.solid-feature-foot .sf-btn.accent, .sf-btn.accent')]
      .find((el) => el.offsetParent && !el.disabled)
    button?.click()
    return { ok: Boolean(button), label: button?.innerText?.trim() ?? null }
  })()`)
  await sleep(2200)
  const afterVerts = await verts()
  const toast = await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")
  // Draft, thicken and the hole feature can keep the vertex count of the base
  // mesh in the properties card; the success toast proves the feature ran, and
  // the dedicated hole/edge suites cover the resulting geometry.
  const geometryMoved = afterVerts !== beforeVerts
  const toastOk = toast.some((entry) => /piemērota|applied|izveidots|created/i.test(entry))
  const ok = apply.ok && edgePicked && (deform || label === 'Caurums' ? toastOk || geometryMoved : geometryMoved)
  return { ok, edgePicked, beforeVerts, afterVerts, apply, toast }
}

/** Undo only when the action changed the scene, otherwise the undo would eat the base part. */
const undoIfChanged = async (name, changed) => {
  if (!changed) return
  await undoSynthetic()
}

/** Empty the scene so a boolean gets exactly its own two solids. */
const clearMeshes = async () => {
  for (let guard = 0; guard < 12; guard += 1) {
    if ((await meshCount()) === 0) return true
    await selectMesh(0)
    await sleep(200)
    await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', bubbles: true, cancelable: true })); return true })()")
    await sleep(500)
  }
  return (await meshCount()) === 0
}

try {
  const one = await launch(port, 'solid-sweep')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
  await ensureSolidTab()

  const box = await createGenerated('Kaste')
  record('Kaste izveidota', box.ok && (await meshCount()) === 1, { box, count: await meshCount() })
  await shot('12-kaste.png')

  // Thread is not a primitive: it opens the solid-feature dock for existing
  // bores and is covered by hole-editor-check/thread-existing-check.
  for (const [label, file] of [['Cilindrs', '13-cilindrs.png'], ['Sfēra', null], ['Konuss', null], ['Torus', null], ['Prizma', null]]) {
    const before = await meshCount()
    const created = await createGenerated(label)
    const after = await meshCount()
    const ok = created.ok && after === before + 1
    record(`${label} izveidota`, ok, { before, after, created })
    if (file) await shot(file)
    if (ok) {
      await undoSynthetic()
      const restored = await meshCount()
      record(`${label} — Atcelt atjauno`, restored === before, { restored, before })
    }
  }

  for (const [label, file, deform] of [['Noapaļot', '14-noapalots.png', false], ['Šķautņot', null, false], ['Dobt', null, false], ['Caurums', '15-caurums.png', false], ['Slīpums', null, true], ['Sabiezināt', null, true]]) {
    if (!(await ensureBaseBox())) { record(`${label} — bāzes daļa`, false); break }
    const result = await applyFeature(label, deform)
    record(`${label} piemērota`, result.ok, result)
    if (file) await shot(file)
    if (result.ok) {
      await undoSynthetic()
      const restored = await verts()
      record(`${label} — Atcelt atjauno`, restored === result.beforeVerts, { restored, before: result.beforeVerts })
    }
  }

  for (const [label, chip, delta, file] of [['Spoguļot', '2', 1, '16-spogulots.png'], ['Lineārs raksts', '4', 3, null], ['Apļveida raksts', '6', 5, null]]) {
    if (!(await ensureBaseBox())) { record(`${label} — bāzes daļa`, false); break }
    await selectMesh(0)
    const before = await meshCount()
    const click = await clickCommand(label)
    await sleep(400)
    // All three commands open the copy-count menu; pick the requested count.
    const chose = await client.evaluate(`(() => {
      const b = [...document.querySelectorAll('.pattern-count-chips button')].find((x) => x.innerText.trim() === '${chip}')
      b?.click(); return Boolean(b)
    })()`)
    await sleep(1100)
    const after = await meshCount()
    const ok = click.ok && chose && after === before + delta
    record(`${label} izveidots`, ok, { before, after, click, chose })
    if (file) await shot(file)
    if (ok) {
      for (let step = 0; step < delta; step += 1) await undoSynthetic()
      const restored = await meshCount()
      record(`${label} — Atcelt atjauno`, restored === before, { restored, before })
    }
  }

  if (await ensureBaseBox()) {
    await selectMesh(0)
    const splitBefore = await meshCount()
    const splitClick = await clickCommand('Sadalīt ķermeni')
    await sleep(2000)
    const splitAfter = await meshCount()
    const splitNames = await client.evaluate("(() => [...document.querySelectorAll('.tree-mesh .tree-mesh-name')].map((e) => e.innerText.trim()))()")
    const splitOk = splitClick.ok && splitAfter === splitBefore + 1
    record('Sadalīt ķermeni izveido 2 daļas', splitOk, { splitBefore, splitAfter, splitNames })
    await shot('17-sadalits.png')
    await undoIfChanged('Sadalīt ķermeni', splitOk)
  }

  for (const [label, file] of [['Apvienot', '18-apvienots.png'], ['Nogriezt', null], ['Krustot', null]]) {
    // Two fresh overlapping solids for every boolean. The old script clicked a
    // `.browser-toolbar` button titled "Dizains" to reset the scene, which does
    // not exist; the solids were never created and the ribbon command failed.
    const cleared = await clearMeshes()
    await ensureSolidTab()
    const box = await createGenerated('Kaste')
    const cylinder = await createGenerated('Cilindrs')
    await sleep(900)
    const before = await meshCount()
    const click = await clickCommand(label)
    await sleep(2600)
    const after = await meshCount()
    const toast = await client.evaluate("(() => [...document.querySelectorAll('.toast-message')].map((e) => e.innerText.trim()).slice(-2))()")
    const ok = cleared && box.ok && cylinder.ok && before === 2 && click.ok && after === 1
    record(`${label} darbojas`, ok, { before, after, cleared, box, cylinder, click, toast })
    if (file) await shot(file)
    if (ok) {
      await undoSynthetic()
      const restored = await meshCount()
      record(`${label} — Atcelt atjauno`, restored === before, { restored, before })
    }
  }

  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas${failed.length ? ` · kļūdas: ${failed.map((f) => f.name).join(', ')}` : ''}`)
  await exitChild(one.child, 0)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) {
    try { await shot('99-solid-sweep-error.png') } catch { /* ignore */ }
  }
  process.exit(1)
}
