import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/** Screenshot of the catalogue kitchen run with its new vertical handles. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13420 + (process.pid % 200))
const dir = join(outDir, 'catalog-handles')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(400)
  return ok
}
const setInput = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`)
const setSelect = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const main = async () => {
  const { child, client } = await launch(port, 'catalog-handles-shots')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
    await client.evaluate(`(() => {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: 'lv' }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      localStorage.setItem('symcad-language', 'lv')
      setTimeout(() => location.reload(), 60)
      return true
    })()`)
    await sleep(3000)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog')
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)
    await setInput(client, '[data-catalog-search]', 'Virtuves komplekts 2400 — balts')
    await sleep(600)
    await click(client, '[data-catalog-open-row="kitchen-run-white"]')
    await sleep(3000)
    // Catalogue card and its isometric preview.
    await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
    await sleep(700)
    const catalog = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'catalog-vertical-handles.png'), Buffer.from(catalog.data, 'base64'))
    log('shot catalog-vertical-handles')
    // The 3D review of the same run (taller preview, vertical pulls on both rows).
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1200)
    const view = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'catalog-run-3d.png'), Buffer.from(view.data, 'base64'))
    log('shot catalog-run-3d')

    // A chest of drawers: every drawer front pulls from its centre, horizontally.
    await client.evaluate(`document.querySelector('[data-furniture-catalog]')?.scrollIntoView({ block: 'start' })`)
    await sleep(500)
    await setSelect(client, '[data-catalog-section]', 'bedroom')
    await sleep(500)
    await setInput(client, '[data-catalog-search]', 'Kumode 800 — 3')
    await sleep(600)
    await click(client, '[data-catalog-open-row="chest-of-drawers"]')
    await sleep(2600)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1000)
    const chest = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'catalog-chest-drawers.png'), Buffer.from(chest.data, 'base64'))
    log('shot catalog-chest-drawers')
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
