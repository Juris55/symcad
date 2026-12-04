import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, exitChild, killApp, outDir } from './lib.mjs'

/** Screenshots of the composition builder: the card, the assembled run and the bill. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13620 + (process.pid % 300))
const dir = join(outDir, 'composition')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const click = async (client, selector) => {
  const ok = await client.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  await sleep(300)
  return ok
}
const shotEl = async (client, selector, name) => {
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
  const { child, client } = await launch(port, 'composition-shots')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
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
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'manufacturing dialog')
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(700)

    // Build a small kitchen run: 3 base, 2 upper, 1 antresole, one sliding base.
    await click(client, '[data-composition-add-base]')
    await click(client, '[data-composition-add-base]')
    await click(client, '[data-composition-add-upper]')
    await click(client, '[data-composition-add-upper]')
    await click(client, '[data-composition-add-top]')
    await sleep(500)
    await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('[data-composition-unit]')]
      const base = rows.find((row) => row.querySelector('[data-composition-row]')?.value === 'base')
      const select = base?.querySelector('[data-composition-door-style]')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'sliding')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(300)
    await click(client, '[data-composition-add-long-worktop]')
    await click(client, '[data-composition-add-short-worktop]')
    await sleep(600)
    // The card is long: photograph its top (heading and sections) and the
    // worktop rows as the shop configured them.
    await client.evaluate(`document.querySelector('[data-project-composition]')?.scrollIntoView({ block: 'start' })`)
    await sleep(500)
    const cardTop = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'composition-card.png'), Buffer.from(cardTop.data, 'base64'))
    log('shot composition-card')
    await client.evaluate(`(() => { const rows = [...document.querySelectorAll('[data-composition-worktop]')]; rows[rows.length - 1]?.scrollIntoView({ block: 'center' }); return true })()`)
    await sleep(500)
    const worktops = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'composition-worktops.png'), Buffer.from(worktops.data, 'base64'))
    log('shot composition-worktops')

    await click(client, '[data-composition-create]')
    await waitFor(async () => (await client.evaluate(`document.querySelectorAll('[data-part-select] option').length`)) >= 20, 'parts', 180000)
    await sleep(1200)
    await shotEl(client, '[data-hardware-list]', 'composition-hardware')

    // Frame the assembled run in the viewport.
    await client.evaluate(`(() => {
      const dialog = document.querySelector('[role="dialog"]')
      if (dialog) dialog.style.visibility = 'hidden'
      return true
    })()`)
    await sleep(500)
    await client.evaluate("document.querySelector('canvas')?.click()")
    for (const [key, code] of [['f', 70]]) {
      await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: 'KeyF', windowsVirtualKeyCode: code, nativeVirtualKeyCode: code })
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: 'KeyF', windowsVirtualKeyCode: code, nativeVirtualKeyCode: code })
    }
    await sleep(1800)
    const view = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, 'composition-3d.png'), Buffer.from(view.data, 'base64'))
    log('shot composition-3d')
    await client.evaluate(`(() => { const dialog = document.querySelector('[role="dialog"]'); if (dialog) dialog.style.visibility = ''; return true })()`)
    await sleep(300)
  } finally {
    client.close()
    killApp(port)
    await exitChild(child)
  }
  log('done', dir)
}

main().catch((error) => { log('FATAL', error?.stack || String(error)); killApp(port); process.exitCode = 1 })
