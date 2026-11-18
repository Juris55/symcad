import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/** Capture a hinge inserted from the Part library, once per interface language. */
const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9560 + index
  let client
  let child
  try {
    const one = await launch(port, `hinge-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(700)
    await client.evaluate(`(() => {
      const select = document.querySelector('.start-nav-language select')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(800)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
    await sleep(900)

    await client.evaluate("document.querySelector('.browser-toolbar button:nth-child(4)')?.click()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.library-modal')"), 'library', 15000)
    await sleep(1000)
    const cards = await client.evaluate(`(() => [...document.querySelectorAll('.library-card')].map((card) => (card.innerText || '').replace(/\\s+/g, ' ').slice(0, 120)))()`)
    log(language, 'cards', JSON.stringify(cards.filter((text) => /hinge|eņģe|scharnier|петл|vyris|hing|топса/i.test(text)).slice(0, 8)))
    const clicked = await client.evaluate(`(() => {
      const re = /hinge|eņģe|scharnier|петл|vyris|hing|топса/i
      const card = [...document.querySelectorAll('.library-card')].find((entry) => re.test(entry.innerText || ''))
      if (!card) return false
      const button = card.querySelector('.library-card-actions button')
      if (!button) return false
      button.click()
      return true
    })()`)
    log(language, 'insert', clicked)
    if (!clicked) throw new Error('no hinge card')
    await waitFor(async () => (await client.evaluate("document.querySelectorAll('.tree-mesh-name').length")) > 0, 'hinge mesh', 30000)
    await sleep(1400)
    await client.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }))")
    await sleep(1200)
    const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-hinge.png`), Buffer.from(result.data, 'base64'))
    if (language === 'en') writeFileSync(join(dir, 'hinge.png'), Buffer.from(result.data, 'base64'))
    log(language, 'shot')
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
