import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { killApp, launch, log, outDir, waitFor } from './lib.mjs'

/** The catalogue card itself, as the shop clicks it. */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13890 + (process.pid % 90))
const tag = 'catalog-card'
const dir = join(outDir, tag)
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const shot = async (client, selector, file, scale = 1.6) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) }
  })()`)
  if (!rect || rect.width < 40) { log('shot skipped', file); return false }
  await sleep(700)
  const image = await client.send('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: false,
    clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale },
  })
  writeFileSync(join(dir, file), Buffer.from(image.data, 'base64'))
  log('shot', file)
  return true
}

const main = async () => {
  const { client } = await launch(port, tag)
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(800)
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(800)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog', 30000)
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(900)
    await client.evaluate(`(() => {
      const set = (sel, value) => {
        const el = document.querySelector(sel)
        if (!el) return
        const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      }
      set('[data-catalog-section]', 'wardrobes')
      set('[data-catalog-search]', 'Skapis 1200')
    })()`)
    await sleep(1400)
    await shot(client, '[data-catalog]', 'catalog-wardrobes.png', 1.2)
    await shot(client, '[data-furniture-catalog]', 'catalog-panel.png', 1.2)
    log('done', dir)
  } finally {
    await killApp(port)
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
