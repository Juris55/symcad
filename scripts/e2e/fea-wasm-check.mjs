// End-to-end check for the Rust/WASM FEA kernel in the real Electron app.
//
// Creates a box, opens Tools -> Advanced tools -> FEA, clicks Run analysis and
// checks that the WASM module compiled, no FEA fallback warning was logged and
// the result table is shown. Run `npm run build` before this script.
//
//   npm run test:fea-wasm-ui
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

const port = 9361
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

let client
let child
try {
  const one = await launch(port, 'fea-wasm-check')
  client = one.client
  child = one.child
  await client.send('Page.enable')
  // Probe every reload so the FEA module load is visible without touching app code.
  await client.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.__wasmProbe = { compile: 0, instantiate: 0, bytes: 0, error: null, warnings: [] };
      const compile = WebAssembly.compile.bind(WebAssembly);
      WebAssembly.compile = (bytes) => {
        window.__wasmProbe.compile += 1;
        window.__wasmProbe.bytes = (bytes && bytes.byteLength) || 0;
        return compile(bytes).catch((error) => { window.__wasmProbe.error = String(error); throw error; });
      };
      const instantiate = WebAssembly.instantiate.bind(WebAssembly);
      WebAssembly.instantiate = (...args) => { window.__wasmProbe.instantiate += 1; return instantiate(...args); };
      const warn = console.warn;
      console.warn = (...args) => {
        const text = args.map(String).join(' ');
        if (/FEA|WASM/i.test(text)) window.__wasmProbe.warnings.push(text.slice(0, 200));
        warn(...args);
      };
    `,
  })
  await client.send('Page.reload')
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready', 60000)
  await sleep(1000)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 60000)
  await sleep(1000)

  // Create a body so the FEA tab has something to analyse.
  await client.evaluate(`(() => {
    const tab = [...document.querySelectorAll('.workspace-tab')].find((b) => (b.innerText || '').toLowerCase().includes('cietvielas'))
    if (tab) tab.click()
  })()`)
  await sleep(500)
  await client.evaluate(`(() => {
    const re = /^(Kaste|Box)$/i
    const button = [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || '').trim()) || re.test((b.getAttribute('title') || '').trim()))
    if (button) button.click()
  })()`)
  await waitFor(() => client.evaluate(`!!document.querySelector('.part-builder-modal')`), 'part builder', 15000)
  await sleep(300)
  await client.evaluate(`(() => {
    const button = [...document.querySelectorAll('.part-builder-modal button')].find((b) => (b.innerText || '').includes('Izveidot deta'))
    if (button) button.click()
  })()`)
  await sleep(1200)
  record('Kaste izveidota', await client.evaluate(`(document.querySelector('.object-card')?.innerText || '').length > 0`))

  await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
  await sleep(400)
  await client.evaluate(`document.querySelector('[data-command="advancedTools"]')?.click()`)
  await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'advanced dialog', 30000)
  await sleep(600)
  await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="fea"]')?.click()`)
  await sleep(600)

  const clicked = await client.evaluate(`(() => {
    const re = /^(Aprēķināt|Run analysis|Рассчитать|Berechnen|Розрахувати|Apskaičiuoti|Arvuta|Есептеу)$/i
    const hit = [...document.querySelectorAll('[role="dialog"] button')].find((b) => re.test((b.innerText || '').trim()))
    if (!hit || hit.disabled) return false
    hit.click()
    return true
  })()`)
  record('FEI poga atrasta un nospiesta', clicked)
  const shown = await waitFor(
    () => client.evaluate(`document.querySelector('[role="dialog"]')?.innerText.includes('MPa')`),
    'fea result',
    25000,
  ).then(() => true).catch(() => false)
  record('Rezultātu tabula parādās', shown)

  const probe = await client.evaluate('window.__wasmProbe')
  record('WASM modulis ielādēts', probe.compile > 0 && probe.instantiate > 0 && probe.error === null, JSON.stringify({ bytes: probe.bytes, error: probe.error }))
  record('Nav FEA rezerves ceļa brīdinājuma', probe.warnings.length === 0, JSON.stringify(probe.warnings))

  const shot = await client.send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, 'fea-wasm-result.png'), Buffer.from(shot.data, 'base64'))
  log('screenshot', join(outDir, 'fea-wasm-result.png'))

  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(500)
  const code = await exitChild(child, 10000)
  if (code === 'timeout') killApp(port)
} catch (error) {
  log('ERROR', String(error?.stack || error))
  results.push({ name: 'izpilde', ok: false })
  if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
  if (child) await exitChild(child, 3000)
  killApp(port)
}

const passed = results.filter((entry) => entry.ok).length
console.log('')
console.log(`SymCad E2E — Rust/WASM FEA: ${passed}/${results.length} pārbaudes izturētas`)
process.exit(passed === results.length ? 0 : 1)
