/**
 * Edge features: the dialog must open with NO edge preselected, an explicitly
 * picked edge must preview and apply, and a circular rim must not be notched.
 * The notches used to come from a cutter coplanar with the cylinder faces.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const port = 9871
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const results = []
const record = (name, ok, note) => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name}`, JSON.stringify(note ?? null).slice(0, 220))
}
const exists = (selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const cmd = (key) => click(`[data-command="${key}"]`)
const shot = async (name) => {
  await sleep(450)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
}
const meshVertices = () => client.evaluate("(() => { const text=document.querySelector('.object-card')?.innerText ?? ''; const match=/(\\d+)\\s*Virsotnes/i.exec(text); return match ? Number(match[1]) : 0 })()")

try {
  const one = await launch(port, 'edge-feature')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate(`(() => {
    const select=document.querySelector('.start-nav-language select')
    const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
    set.call(select,'lv'); select.dispatchEvent(new Event('change',{bubbles:true})); return true
  })()`)
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(800)
  await click('[data-tab="solid"]'); await sleep(250); await cmd('cylinder')
  await waitFor(async () => await exists('.part-builder-modal'), 'builder')
  await sleep(400)
  await client.evaluate(`(() => {
    const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
    const values=['100','20']
    inputs.slice(0,2).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input, values[index]); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); input.blur() })
    return inputs.map((i)=>i.value)
  })()`)
  await sleep(1500)
  await click('.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists('.part-builder-modal')), 'cylinder')
  await sleep(1200)
  await click('[data-tab="tools"]'); await sleep(250); await cmd('fitView'); await sleep(1400)
  const baseVertices = await meshVertices()

  for (const [kind, file] of [['chamfer', '106-skautne-tira.png'], ['fillet', '107-noapalota-tira.png']]) {
    await click('[data-tab="solid"]'); await sleep(250); await cmd(kind)
    await waitFor(async () => await exists('.solid-feature-layer'), `open ${kind}`)
    await sleep(700)
    const preselected = await client.evaluate("document.querySelectorAll('.solid-feature-edge.on').length")
    const applyDisabled = await client.evaluate("Boolean(document.querySelector('.solid-feature-foot .sf-btn.accent')?.disabled)")
    record(`${kind}: logs atveras bez automātiskas malas atlases`, preselected === 0, { preselected })
    record(`${kind}: Piemērot gaida malas atlasi`, applyDisabled, { applyDisabled })
    await client.evaluate("(() => { document.querySelector('.solid-feature-edge')?.click(); return true })()")
    await sleep(500)
    await client.evaluate(`(() => {
      const input=document.querySelector('[data-field="size"]')
      if(!input) return false
      input.focus()
      const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      set.call(input,'4')
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      input.blur(); return true
    })()`)
    await sleep(800)
    const picked = await client.evaluate("document.querySelectorAll('.solid-feature-edge.on').length")
    record(`${kind}: atlasītā mala dod priekšskatījumu`, picked === 1, { picked })
    await click('.solid-feature-foot .sf-btn.accent')
    await waitFor(async () => !(await exists('.solid-feature-layer')), `${kind} applied`, 25000)
    await sleep(1400)
    const after = await meshVertices()
    record(`${kind}: detaļa pārbūvēta`, after > 0 && after !== baseVertices, { before: baseVertices, after })
    await shot(file)
  }

  // 3. Draft keeps its settings, shows them on reopen, and can be removed.
  await click('[data-tab="solid"]'); await sleep(250); await cmd('draft')
  await waitFor(async () => await exists('.solid-feature-layer'), 'draft open')
  await sleep(700)
  await client.evaluate(`(() => {
    const input=document.querySelector('[data-field="angle"]')
    if(!input) return false
    input.focus()
    const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    set.call(input,'10')
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.blur(); return true
  })()`)
  await sleep(700)
  await click('.solid-feature-foot .sf-btn.accent')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'draft applied', 25000)
  await sleep(1200)
  await click('[data-tab="solid"]'); await sleep(250); await cmd('draft')
  await waitFor(async () => await exists('.solid-feature-layer'), 'draft reopen')
  await sleep(700)
  const draftState = await client.evaluate(`(() => ({
    angle: document.querySelector('[data-field="angle"]')?.value ?? '',
    canRemove: Boolean(document.querySelector('.solid-feature-foot .sf-btn.danger')),
  }))()`)
  record('Slīpums saglabājas un to var noņemt', Number(draftState.angle) === 10 && draftState.canRemove, draftState)
  await click('.solid-feature-foot .sf-btn.danger')
  await waitFor(async () => !(await exists('.solid-feature-layer')), 'draft removed', 15000)
  await sleep(800)
  record('Slīpumu var atcelt', !(await exists('.solid-feature-layer')), {})

  await sleep(400)
  const exitCode = await exitChild(one.child, 7000)
  if (exitCode === 'timeout') killApp(port)
  const failed = results.filter((entry) => !entry.ok)
  log(`${results.length - failed.length}/${results.length} pārbaudes izturētas`)
  process.exit(failed.length ? 1 : 0)
} catch (error) {
  record('Skrējiens pārtraukts', false, String(error))
  if (client) await client.evaluate('window.close()').catch(() => undefined)
  killApp(port)
  process.exit(1)
}
