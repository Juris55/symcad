import { launch, waitFor, exitChild, log } from './lib.mjs'

const port = Number(process.argv[2] ?? 9620)
const language = process.argv[3] ?? 'ru'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
try {
  const one = await launch(port, `dump-${language}`)
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(800)
  await client.evaluate(`(() => {
    const select = document.querySelector('.start-nav-language select')
    if (!select) return false
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
    setter.call(select, ${JSON.stringify(language)})
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(900)
  await client.evaluate("document.querySelector('.start-card.primary')?.click()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(900)
  log('tabs', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.workspace-tab')].map((tab) => tab.innerText.trim()))()")))
  await client.evaluate(`(() => {
    const re = /Cietvielas|^Solid$|Volumenkörper|Festkörper|Тверд|Тверде|^Тіло$|Kietas|Tahke|Tahkis|Қатты/i
    const tab = [...document.querySelectorAll('.workspace-tab')].find((entry) => re.test((entry.innerText || '').trim()))
    tab?.click()
    return tab ? tab.innerText.trim() : null
  })()`)
  await sleep(600)
  log('commands', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.su-commandbar-button')].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 40))()")))
  const clicked = await client.evaluate(`(() => {
    const re = /^(Куб|Kubas|Kuup|Kast|Quader|Kaste|Box|Коробка|Қорап|Dėžė)$/i
    const hit = [...document.querySelectorAll('.su-commandbar-button')].find((b) => re.test((b.innerText || '').trim()))
    if (!hit) return null
    hit.click()
    return hit.innerText.trim()
  })()`)
  log('clicked', clicked)
  await sleep(1200)
  log('dialog buttons', JSON.stringify(await client.evaluate("(() => [...document.querySelectorAll('.part-builder-modal button, .settings-modal button')].map((b) => b.innerText.trim()).filter(Boolean).slice(0, 30))()")))
  log('body tail', JSON.stringify(await client.evaluate('document.body.innerText.slice(-600)')))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
