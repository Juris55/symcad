import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, waitDialog, fillDialog, log, outDir, exitChild, killApp } from './lib.mjs'

/**
 * Verifies the real export path with the native folder picker.
 *
 * The other manufacturing check writes through SYMCAD_TEST_EXPORT_DIR; this one
 * leaves the seam off, clicks "Export G-code", waits for the Windows folder
 * picker, types the target folder and then looks for the file on disk.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 9932)
const target = join(outDir, 'native-export')
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
delete process.env.SYMCAD_TEST_EXPORT_DIR

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`)
}

const clickText = (client, selector, needle) => client.evaluate(`(() => {
  const items = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((el) => el.getClientRects().length > 0)
  const hit = items.find((b) => (b.innerText || '').trim().toLowerCase() === ${JSON.stringify(needle)}.toLowerCase())
    || items.find((b) => (b.innerText || '').trim().toLowerCase().includes(${JSON.stringify(needle)}.toLowerCase()))
  if (!hit) return false
  hit.click()
  return true
})()`)

const main = async () => {
  const { child, client } = await launch(port, 'native-export')
  try {
    await sleep(1500)
    await client.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => /darbviet|workspace/i.test(b.textContent || ''))
      hit?.click()
    })()`)
    await sleep(1600)
    await client.evaluate(`(() => {
      const tab = [...document.querySelectorAll('.workspace-tab')].find((t) => /cietviel/i.test(t.innerText || ''))
      tab?.click()
    })()`)
    await sleep(500)
    await client.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => /^(Kaste|Box)$/i.test((b.getAttribute('aria-label') || '').trim()))
      hit?.click()
    })()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('.part-builder-modal')`), 'part builder')
    await clickText(client, '.part-builder-modal button', 'Izveidot detaļu')
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(500)
    await client.evaluate(`[...document.querySelectorAll('[role="dialog"] nav button')][1]?.click()`)
    await sleep(400)
    await clickText(client, '[role="dialog"] button', 'Aprēķināt trajektorijas')
    await waitFor(() => client.evaluate(`(() => [...document.querySelectorAll('[role="dialog"] button')].some((b) => /Eksportēt G-kodu/i.test(b.innerText || '')))()`), 'G-code plan ready', 15000)
    const exportButton = `[...document.querySelectorAll('[role="dialog"] button')].find((b) => /Eksportēt G-kodu/i.test(b.innerText || ''))`
    const locked = await client.evaluate(`(() => { const b=${exportButton}; return Boolean(b && b.innerText.includes('🔒')) })()`)
    const clicked = await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    record('Eksporta poga nospiesta', clicked, '')
    if (locked) {
      await waitFor(() => client.evaluate("Boolean(document.querySelector('[data-sim-checked]'))"), 'simulation gate', 5000)
      await client.evaluate("document.querySelector('[data-sim-checked]')?.click()")
      await sleep(400)
      await client.evaluate("[...document.querySelectorAll('[role=\"dialog\"] nav button')][1]?.click()")
      await sleep(400)
      await clickText(client, '[role="dialog"] button', 'Eksportēt G-kodu')
    }

    // PowerShell decodes the window title in the OEM code page, so match the
    // ASCII part of "G-kods: izvēlies mapi" rather than the diacritics.
    let dialogSeen = true
    try {
      await waitDialog('G-kods', 20000)
    } catch (error) {
      dialogSeen = false
      log(String(error?.message ?? error).slice(0, 300))
    }
    record('Windows mapes izvēlne parādījās', dialogSeen, '')

    if (dialogSeen) {
      fillDialog('G-kods', target)
      const deadline = Date.now() + 12000
      let written = []
      while (Date.now() < deadline) {
        written = readdirSync(target).filter((name) => name.toLowerCase().endsWith('.nc'))
        if (written.length) break
        await sleep(300)
      }
      record('G-kods ierakstīts izvēlētajā mapē', written.length > 0, written.join(', '))
      if (!written.length) {
        log('dialog still open; listing', ps(['-List']).slice(0, 400))
      }
    }
    const finalFiles = existsSync(target) ? readdirSync(target) : []
    log('files:', finalFiles.join(', ') || '(none)')
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  const failed = results.filter((entry) => !entry.ok)
  log(`\n${results.length - failed.length}/${results.length} checks passed`)
  process.exitCode = failed.length ? 1 : 0
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
