import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, log, killApp, outDir } from './lib.mjs'

/**
 * The path the shop reported: the saved sliding cabinet in the library, not
 * the catalogue row. Its stored panels are repaired on load, so this opens the
 * library entry and photographs the 3D look of the piece.
 */
const port = Number(process.env.SYMCAD_E2E_PORT ?? 13740 + (process.pid % 150))
const dir = join(outDir, 'library-sliding')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const shot = async (client, name) => {
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, name), Buffer.from(result.data, 'base64'))
  log('shot', name)
}

const main = async () => {
  const { child, client } = await launch(port, 'library-sliding')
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

    // Rīki → Mēbeļu projekts
    await client.evaluate(`(() => {
      const buttons = [...document.querySelectorAll('button')]
      const tools = buttons.find((b) => /^Rīki$/.test(b.textContent.trim()))
      if (tools) tools.click()
      return true
    })()`)
    await sleep(600)
    await client.evaluate(`(() => {
      const item = [...document.querySelectorAll('button, [role="menuitem"], li')]
        .find((el) => /Mēbeļu projekts/.test(el.textContent) && el.offsetParent)
      if (item) item.click()
      return Boolean(item)
    })()`)
    await sleep(2500)
    await waitFor(async () => (await client.evaluate(`Boolean(document.querySelector('[data-project-library]'))`)), 'library')

    const rows = await client.evaluate(`(() => {
      const library = document.querySelector('[data-project-library]')
      return [...library.querySelectorAll('[data-library-open]')].map((button) => ({
        id: button.getAttribute('data-library-open'),
        text: button.closest('tr')?.innerText ?? '',
      }))
    })()`)
    log('library rows', JSON.stringify(rows))
    const sliding = rows.find((row) => /bīdām/i.test(row.text)) ?? rows.find((row) => /sliding/i.test(row.id))
    if (!sliding) { log('no sliding entry in the library'); return }
    await client.evaluate(`document.querySelector('[data-library-open="${sliding.id}"]')?.click()`)
    await sleep(1500)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(3000)
    await client.evaluate(`document.querySelector('[data-furniture-inspect]')?.scrollIntoView({ block: 'start' })`)
    await sleep(1200)
    const parts = await client.evaluate(`(() => {
      const list = document.querySelector('[data-axis-list], [data-preview-parts]')
      return list ? list.innerText.slice(0, 400) : ''
    })()`)
    log('parts list', parts)
    await shot(client, '01-library-sliding-3d.png')
    await client.evaluate(`document.querySelector('[data-preview-open]')?.click()`)
    await sleep(900)
    await shot(client, '02-library-sliding-open.png')
  } finally {
    killApp(port)
    try { child.kill() } catch { /* already gone */ }
    log('done', dir)
  }
}

main().catch((error) => { console.error(error); process.exit(1) })
