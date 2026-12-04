import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, killApp, outDir } from './lib.mjs'

/**
 * The wall cabinets of a kitchen run set to sliding doors: photographs the 3D
 * look and proves the bill carries leaves only, with no face frame in front.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13820 + (process.pid % 120))
const dir = join(outDir, 'upper-sliding')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const shot = async (client, name) => {
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}

const main = async () => {
  const { child, client } = await launch(port, 'upper-sliding')
  try {
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(800)
    await client.evaluate(`(() => {
      const raw = localStorage.getItem('symcad-settings')
      const parsed = raw ? JSON.parse(raw) : { state: {}, version: 0 }
      parsed.state = { ...(parsed.state || {}), language: 'lv', theme: 'dark' }
      localStorage.setItem('symcad-settings', JSON.stringify(parsed))
      return true
    })()`)
    await client.evaluate('location.reload()')
    await sleep(2500)
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'reloaded')

    // The proven route: leave the start screen, then open the manufacturing
    // dialog from the Tools tab and its Project page.
    await client.evaluate(`document.querySelector('.start-card.primary')?.click()`)
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 40000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturing"]')?.click()`)
    await waitFor(() => client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'dialog')
    await sleep(700)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(800)
    await waitFor(async () => (await client.evaluate(`Boolean(document.querySelector('[data-catalog-open-row]'))`)), 'catalog')

    await client.evaluate(`document.querySelector('[data-catalog-open-row="kitchen-run-white"]')?.click()`)
    await sleep(1200)
    const styleSet = await client.evaluate(`(() => {
      const el = document.querySelector('[data-project-door-style]')
      if (!el) return 'no select'
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(el, 'sliding')
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return el.value
    })()`)
    log('door style set to', styleSet)
    await sleep(800)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(3500)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1200)
    await shot(client, '01-upper-sliding-3d.png')

    const summary = await client.evaluate(`document.querySelector('[data-project-summary]')?.innerText ?? ''`)
    log('summary', summary)
    const frames = await client.evaluate(`(() => {
      const rows = [...document.querySelectorAll('tr')]
        .map((row) => row.innerText.replace(/\\s+/g, ' ').trim())
        .filter((text) => /rāmis|durtiņas|augšējās|durvis/i.test(text))
      return rows
    })()`)
    log('leaf rows', JSON.stringify(frames, null, 1))
    if (frames.some((text) => /rāmis/i.test(text))) throw new Error('a face frame is still in the bill')
    await client.evaluate(`document.querySelector('[data-preview-open]')?.click()`)
    await sleep(1200)
    await shot(client, '02-upper-sliding-open.png')
  } finally {
    killApp(port)
    try { child.kill() } catch { /* gone */ }
    log('done', dir)
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
