/**
 * Refreshes the manual's threaded-hole dialog screenshots so they show the new
 * quick metric thread buttons (M3–M16) in all eight languages.
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const all = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const requested = process.argv.slice(2).filter((value) => all.includes(value))
const languages = requested.length ? requested : all

const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const click = (client, selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const cmd = (client, key) => click(client, `[data-command="${key}"]`)

for (let index = 0; index < languages.length; index += 1) {
  const language = languages[index]
  let client
  let child
  try {
    const one = await launch(9820 + index, `hole-dialog-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const sel=document.querySelector('.start-nav-language select')
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(sel, ${JSON.stringify(language)}); sel.dispatchEvent(new Event('change',{bubbles:true})); return true
    })()`)
    await sleep(550)
    await click(client, '.start-card.primary')
    await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
    await sleep(600)

    await click(client, '[data-tab="solid"]')
    await sleep(300)
    await cmd(client, 'primitiveBox')
    await waitFor(async () => await exists(client, '.part-builder-modal'), 'builder')
    await sleep(350)
    await click(client, '.part-builder-modal .su-accent')
    await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box')
    await sleep(1100)
    await click(client, '[data-tab="solid"]')
    await sleep(250)
    await cmd(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole dialog')
    await sleep(450)
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(400)
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M8'); b?.click(); return Boolean(b) })()")
    await sleep(450)
    await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
    await sleep(500)
    const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-hole-threaded.png`), Buffer.from(result.data, 'base64'))
    log('shot', language)

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(9820 + index)
    log('done', language)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(9820 + index)
  }
}
process.exit(0)
