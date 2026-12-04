import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/** Screenshots of the shelf/divider layout, handle and clothes-rail controls. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13320 + (process.pid % 200))
const dir = join(outDir, 'layout-handles')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const setSelect = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(value)})
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const setInput = (client, selector, value) => client.evaluate(`(() => {
  const el = document.querySelector(${JSON.stringify(selector)})
  if (!el) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(el, ${JSON.stringify(String(value))})
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)
const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(350)
  return ok
}
const shot = async (client, selector, name) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no element ' + name)
  await sleep(500)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  writeFileSync(join(dir, `${name}.png`), Buffer.from(result.data, 'base64'))
  log('shot', name)
}

const main = async () => {
  const { child, client } = await launch(port, 'layout-handles-shots')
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
    // The wardrobe starts without a rail; switch it on so the two rail fields exist.
    if (!(await client.evaluate(`Boolean(document.querySelector('[data-project-rail]')?.checked)`))) {
      await click(client, '[data-project-rail]')
      await sleep(400)
    }

    // Shelf and partition card.
    await setInput(client, '[data-project-height] input', 2200)
    await sleep(600)
    await click(client, '[data-shelf-add]')
    await sleep(400)
    const shelfRows = await client.evaluate(`document.querySelectorAll('[data-shelf-row]').length`)
    if (shelfRows) {
      await setInput(client, `[data-shelf-row] [data-shelf-y]`, 500)
      await setInput(client, `[data-shelf-row] [data-shelf-x]`, 60)
      await setInput(client, `[data-shelf-row] [data-shelf-width]`, 300)
    }
    await click(client, '[data-divider-add]')
    await sleep(300)
    await setInput(client, '[data-divider-row] [data-divider-x]', 300)
    await sleep(500)
    await shot(client, '[data-project-layout]', 'shelf-divider-layout')

    // Clothes rail height and depth.
    await client.evaluate(`document.querySelector('[data-project-hanging-rail]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    if (await client.evaluate(`Boolean(document.querySelector('[data-rail-height]'))`)) {
      await setInput(client, '[data-rail-height]', 1000)
      await setInput(client, '[data-rail-depth]', 200)
      await sleep(500)
      await client.evaluate(`document.querySelector('[data-rail-height]')?.scrollIntoView({ block: 'center' })`)
      await sleep(500)
      const railShot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(join(dir, 'clothes-rail.png'), Buffer.from(railShot.data, 'base64'))
      log('shot clothes-rail')
    }

    // Long vertical surface handle.
    await setSelect(client, '[data-handle-type]', 'bar')
    await sleep(500)
    const orientation = await client.evaluate(`Boolean(document.querySelector('[data-handle-orientation]'))`)
    if (orientation) await setSelect(client, '[data-handle-orientation]', 'vertical')
    await setInput(client, '[data-handle-offset]', 1000)
    await sleep(600)
    await client.evaluate(`document.querySelector('[data-handle-offset]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    const barShot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'handles-bar.png'), Buffer.from(barShot.data, 'base64'))
    log('shot handles-bar')

    // Shaped recessed handle controls.
    await setSelect(client, '[data-handle-type]', 'recessed')
    await sleep(600)
    if (await client.evaluate(`Boolean(document.querySelector('[data-recessed-shape]'))`)) {
      await setSelect(client, '[data-recessed-shape]', 'oval')
      await setInput(client, '[data-recessed-width]', 120)
      await setInput(client, '[data-recessed-height]', 60)
      await setInput(client, '[data-recessed-depth]', 12)
      await setInput(client, '[data-recessed-radius]', 10)
      await setInput(client, '[data-handle-offset]', 900)
      await sleep(700)
      await client.evaluate(`document.querySelector('[data-recessed-width]')?.scrollIntoView({ block: 'center' })`)
      await sleep(600)
      const recessedShot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      writeFileSync(join(dir, 'handle-recessed.png'), Buffer.from(recessedShot.data, 'base64'))
      log('shot handle-recessed')
    }

    // Build the piece and photograph the bill of hardware.
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2800)
    await shot(client, '[data-hardware-list]', 'rail-hardware-list')
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}
main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })


