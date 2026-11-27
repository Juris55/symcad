import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, outDir } from './lib.mjs'

/**
 * One screenshot of the furniture project tab with a catalogue model open and
 * the material pickers in place, for the change report.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 12900 + (process.pid % 300))
const dir = join(outDir, 'furniture-ui')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const main = async () => {
  const { child, client } = await launch(port, 'furniture-ui')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    const language = process.env.SYMCAD_UI_LANG
    if (language) {
      await client.evaluate(`(() => {
        try {
          const raw = localStorage.getItem('symcad-settings')
          const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
          parsed.state = { ...(parsed.state || {}), language: ${JSON.stringify(language)} }
          localStorage.setItem('symcad-settings', JSON.stringify(parsed))
        } catch { /* a broken store is replaced on the next write */ }
        localStorage.setItem('symcad-language', ${JSON.stringify(language)})
        return true
      })()`)
      await client.evaluate('location.reload()')
      await sleep(2500)
      await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 30000)
      await sleep(600)
    }
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog', 30000)
    await sleep(600)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)
    await client.evaluate(`document.querySelector('[data-catalog-open-row="base-cabinet"]')?.click()`)
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-furniture-inspect] [data-preview-part]').length`)) > 0, 'inspect', 25000)
    await sleep(1200)
    const capture = async (name) => {
      const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(join(dir, `${name}${language ? `-${language}` : ''}.png`), Buffer.from(shot.data, 'base64'))
    }
    // The catalogue card and the material/dispatch controls.
    await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
    await sleep(700)
    await capture('01-catalog')
    // The project form with the dimension and material pickers.
    await client.evaluate(`document.querySelector('[data-project-material]')?.scrollIntoView({ block: 'center' })`)
    await sleep(700)
    await capture('02-project')
    // The 3D look and the part editor.
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(900)
    await capture('03-inspect')
    await client.evaluate(`document.querySelector('[data-part-editor]')?.scrollIntoView({ block: 'start' })`)
    await sleep(900)
    await capture('04-part-editor')
    // The fittings in the piece, including the joinery hidden inside the panels.
    await client.evaluate(`(() => {
      for (const selector of ['[data-preview-hardware]', '[data-preview-hidden]']) {
        const box = document.querySelector(selector)
        if (box && !box.checked) box.click()
      }
      document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })
    })()`)
    await sleep(1200)
    await capture('06-hardware')
    // The whole job walked on a sheet before the G-code.
    await client.evaluate(`document.querySelector('[data-sheet-sim-run]')?.click()`)
    await sleep(1600)
    await client.evaluate(`document.querySelector('[data-sheet-sim]')?.scrollIntoView({ block: 'start' })`)
    await sleep(900)
    await capture('05-sheet-sim')
    log('done', dir)
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
}

main().catch((error) => {
  log('FATAL', error?.stack || String(error))
  killApp(port)
  process.exitCode = 1
})
