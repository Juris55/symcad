// Browser regression check for Design → Solid part colors.
//
// The selected body used to blend its real colour 65% toward a blue selection
// tint. Stored mesh colours changed, but the chosen swatch was not what the
// viewport showed. This test checks the stored colour AND the live Three.js
// material for all 20 swatches, in single-colour and per-body modes.
//
//   npm run test:solid-colors
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import sharp from 'sharp'
import { startHarness } from './harness.mjs'
import { root } from './lib.mjs'

const failures = []
const checks = []
const check = (ok, label, detail) => {
  checks.push({ ok: Boolean(ok), label, ...(detail === undefined ? {} : { detail }) })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail === undefined ? '' : ` ${JSON.stringify(detail).slice(0, 600)}`}`)
  if (!ok) failures.push(label)
}
const waitFor = async (test, label, timeoutMs = 90000) => {
  const end = Date.now() + timeoutMs
  let last
  while (Date.now() < end) {
    try { last = await test(); if (last) return last } catch (error) { last = String(error?.message ?? error) }
    await sleep(200)
  }
  throw new Error(`timeout ${label}: ${JSON.stringify(last)}`)
}
const DEFAULT = '#9db4d0'
let harness
try {
  harness = await startHarness({ prefix: 'symcad-solid-colors' })
  const ev = harness.client.evaluate
  await ev(`(() => {
    window.__solidColorErrors = []
    const push = (value) => window.__solidColorErrors.push(String(value).replace(/\\s+/g, ' ').slice(0, 300))
    const original = console.error
    console.error = (...args) => { push(args.map(String).join(' ')); original.apply(console, args) }
    window.addEventListener('error', (event) => push(event.message))
    window.addEventListener('unhandledrejection', (event) => push(event.reason?.stack || event.reason?.message || event.reason))
    return true
  })()`)
  await waitFor(() => ev("Boolean(document.querySelector('.start-card.primary'))"), 'start')
  await ev("document.querySelector('.start-card.primary').click()")
  await waitFor(() => ev("typeof window.symcadDebugOpen === 'function' && Boolean(document.querySelector('.workspace-tab[data-tab=\"design\"]'))"), 'workspace')
  await ev("window.symcadDebugOpen('demo/Kastite_ar_vacinu.symcad')")
  await waitFor(() => ev("document.querySelectorAll('.tree-mesh[data-mesh-id]').length >= 2"), 'demo bodies')
  await sleep(1800)
  await ev("document.querySelector('.workspace-tab[data-tab=\"design\"]')?.click()")
  await sleep(200)
  await ev("document.querySelector('.su-commandbar-button[data-command=\"solidColors\"]')?.click()")
  await waitFor(() => ev("Boolean(document.querySelector('[data-solid-color-all-swatch]'))"), 'colour panel')
  const swatches = await ev("[...document.querySelectorAll('[data-solid-color-all-swatch]')].map((b) => b.getAttribute('data-solid-color-all-swatch'))")
  const meshIds = await ev("[...document.querySelectorAll('.tree-mesh[data-mesh-id]')].map((row) => row.getAttribute('data-mesh-id'))")
  check(swatches.length >= 20, 'At least 20 colour swatches are available', { count: swatches.length })
  check(new Set(swatches.map((c) => c.toLowerCase())).size === swatches.length, 'Every colour swatch is unique')
  check(swatches.every((c) => /^#[0-9a-f]{6}$/i.test(c)), 'Every swatch is a valid six-digit hex colour')
  check(meshIds.length >= 2, 'Demo has several solid bodies', { bodies: meshIds.length })

  const viewportCapture = async () => {
    const rect = await ev("(() => { const r=document.querySelector('.viewport').getBoundingClientRect(); return { x:Math.floor(r.x), y:Math.floor(r.y), width:Math.floor(r.width), height:Math.floor(r.height), scale:1 } })()")
    const { data } = await harness.client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false, clip: rect })
    return Buffer.from(data, 'base64')
  }
  const difference = async (a, b) => {
    const meta = await sharp(a).metadata()
    const crop = { left: Math.floor(meta.width * 0.2), top: Math.floor(meta.height * 0.15), width: Math.floor(meta.width * 0.6), height: Math.floor(meta.height * 0.65) }
    const [x, y] = await Promise.all([sharp(a).extract(crop).removeAlpha().raw().toBuffer(), sharp(b).extract(crop).removeAlpha().raw().toBuffer()])
    let total = 0
    for (let i = 0; i < x.length; i++) total += Math.abs(x[i] - y[i])
    return total / Math.max(1, x.length) / 255
  }
  const normaliseHex = (value) => String(value || '').toLowerCase()
  const readMaterials = () => ev('window.symcadDebugSolidMaterials?.() ?? []')
  const readMeshes = () => ev('window.symcadDebugState()')

  // Select the first body, so its selection glow is active during every swatch click.
  await ev(`document.querySelector('[data-mesh-id="${meshIds[0]}"]')?.click()`)
  await sleep(350)
  const initial = await viewportCapture()
  let allMaterialMatch = true
  let allStateMatch = true
  let allActiveMatch = true
  let allSurfacesUntinted = true
  let darkCapture = null
  let bestRed = null
  for (const swatch of swatches) {
    const clicked = await ev(`(() => { const b=document.querySelector('[data-solid-color-all-swatch="${swatch}"]'); if (!b) return false; b.click(); return true })()`)
    if (!clicked) { allActiveMatch = false; continue }
    await sleep(180)
    const state = await readMeshes()
    const materials = await readMaterials()
    const expected = normaliseHex(swatch)
    if (!state.every((mesh) => normaliseHex(mesh.color) === expected)) allStateMatch = false
    if (materials.length !== meshIds.length || !materials.every((material) => normaliseHex(material.color) === expected)) allMaterialMatch = false
    if (!materials.every((material) => normaliseHex(material.emissive) === '#000000' && material.emissiveIntensity === 0)) allSurfacesUntinted = false
    if (!(await ev(`Boolean(document.querySelector('[data-solid-color-all-swatch="${swatch}"].on'))`))) allActiveMatch = false
    if (expected === '#e05a5a') bestRed = await viewportCapture()
    if (expected === '#2f3540') darkCapture = await viewportCapture()
  }
  check(allStateMatch, 'Single-colour mode stores the clicked swatch on every solid body')
  check(allMaterialMatch, 'All live Three.js materials show the clicked swatch, including the selected body')
  check(allSurfacesUntinted, 'Selection adds no blue glow or tint, so dark colours match on selected and unselected bodies')
  check(allActiveMatch, 'The clicked swatch is marked active in the panel')
  const redDifference = bestRed ? await difference(initial, bestRed) : 0
  check(redDifference > 0.012, 'The selected body visibly changes from the initial blue to the red swatch', { difference: Number(redDifference.toFixed(4)) })
  if (bestRed) {
    await mkdir(join(root, '.tmp', 'solid-colors-qa'), { recursive: true })
    await writeFile(join(root, '.tmp', 'solid-colors-qa', 'fixed-red-selected.png'), bestRed)
  }
  if (darkCapture) await writeFile(join(root, '.tmp', 'solid-colors-qa', 'fixed-dark-selected.png'), darkCapture)

  // Per-body mode: only the chosen body changes; the other keeps its colour.
  await ev(`(() => { const select=document.querySelector('[data-solid-color-mode]'); const setter=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set; setter.call(select,'perPart'); select.dispatchEvent(new Event('change',{bubbles:true})); return true })()`)
  await sleep(300)
  check(await ev("Boolean(document.querySelector('[data-solid-body-row]'))"), 'Per-body mode exposes the selected body colour controls')
  const firstId = meshIds[0]
  const secondId = meshIds[1]
  await ev(`document.querySelector('[data-solid-body-row="${firstId}"]')?.click()`)
  await sleep(250)
  const firstTarget = '#e8d24a'
  const secondBefore = normaliseHex((await readMeshes()).find((mesh) => mesh.id === secondId)?.color)
  await ev(`document.querySelector('[data-solid-body-swatch="${firstId}:${firstTarget}"]')?.click()`)
  await sleep(250)
  const perState = await readMeshes()
  const perMaterials = await readMaterials()
  check(normaliseHex(perState.find((mesh) => mesh.id === firstId)?.color) === firstTarget, 'Per-body mode changes the chosen body to the clicked swatch')
  check(normaliseHex(perState.find((mesh) => mesh.id === secondId)?.color) === secondBefore, 'Per-body mode leaves the other body unchanged')
  check(perMaterials.every((material) => normaliseHex(material.color) === normaliseHex(perState.find((mesh) => mesh.id === material.id)?.color)), 'Per-body mode renders each body with its own stored colour')

  // Reset: stored colours clear and the viewport returns to the default solid colour.
  await ev("document.querySelector('[data-solid-color-reset]')?.click()")
  await sleep(300)
  const reset = await readMeshes()
  const resetMaterials = await readMaterials()
  check(reset.every((mesh) => mesh.color === null), 'Reset clears custom colours from all bodies')
  check(resetMaterials.length === meshIds.length && resetMaterials.every((material) => normaliseHex(material.color) === DEFAULT), 'Reset returns every live material to the default solid colour', resetMaterials)

  const errors = await ev("(window.__solidColorErrors || []).filter((m) => !/WebGL|ResizeObserver|GPU stall|favicon/i.test(m))")
  check(errors.length === 0, 'No console errors during the colour pass', errors)
  await mkdir(join(root, '.tmp', 'solid-colors-qa'), { recursive: true })
  await writeFile(join(root, '.tmp', 'solid-colors-qa', 'check-results.json'), JSON.stringify({ checks, failures }, null, 2))
} catch (error) {
  check(false, 'Colour check crashed', String(error?.stack ?? error).slice(0, 1200))
} finally {
  harness?.close()
}
console.log(failures.length ? `${failures.length} FAILED` : 'ALL CHECKS PASSED')
process.exit(failures.length ? 1 : 0)
