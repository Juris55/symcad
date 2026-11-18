import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9460 + index
  let client
  let child
  try {
    const one = await launch(port, `manual-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const select = document.querySelector('.start-nav-language select')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace')
    await sleep(650)
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.titlebar-right .launch-button')]; buttons[1]?.click(); return buttons.length })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.tutorial-center')"), 'tutorial')
    await sleep(600)
    await client.evaluate("document.querySelector('[data-topic=\"sketch\"]')?.click()")
    await waitFor(async () => await client.evaluate("(() => { const imgs=[...document.querySelectorAll('.tutorial-gallery img')]; return imgs.length >= 2 && imgs.every((img) => img.naturalWidth > 0) })()"), 'gallery')
    await client.evaluate("(() => { const page=document.querySelector('.tutorial-page'); if(page) page.scrollTop=0; window.dispatchEvent(new Event('resize')); return true })()")
    await sleep(700)
    const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-tutorial.png`), Buffer.from(result.data, 'base64'))
    log('shot', language)
    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(port)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
  }
}

process.exit(0)
