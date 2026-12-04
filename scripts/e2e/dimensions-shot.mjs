import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/** Screenshot of the 3D dimension overlay and its editable panel. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13220 + (process.pid % 200))
const dir = join(outDir, 'dimensions')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(300)
  return ok
}
const setSelect = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const main = async () => {
  const { child, client } = await launch(port, 'dimensions-shots')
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
    await setSelect(client, '[data-project-kind]', 'wardrobe')
    await sleep(800)
    await click(client, '[data-project-create]')
    await sleep(2600)
    await click(client, '[data-preview-dimensions]')
    await sleep(1200)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1000)
    const view = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'dimensions-3d.png'), Buffer.from(view.data, 'base64'))
    log('shot dimensions-3d')
    await client.evaluate(`document.querySelector('[data-preview-dimension-panel]')?.scrollIntoView({ block: 'start' })`)
    await sleep(900)
    const panel = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'dimensions-panel.png'), Buffer.from(panel.data, 'base64'))
    log('shot dimensions-panel')
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
