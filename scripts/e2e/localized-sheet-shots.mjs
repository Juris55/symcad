import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const shot = async (client, file) => {
  await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
  await sleep(700)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}

const fit = async (client) => {
  await client.evaluate("document.querySelector('[data-tab=\"tools\"]')?.click()")
  await sleep(250)
  await client.evaluate("document.querySelector('[data-command=\"fitView\"]')?.click()")
  await sleep(1700)
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9500 + index
  let client
  let child
  try {
    const one = await launch(port, `sheet-${language}`)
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

    await client.evaluate("document.querySelector('[data-tab=\"sheet\"]')?.click()")
    await sleep(350)
    await client.evaluate("document.querySelector('[data-command=\"templateLabel\"]')?.click()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'sheet builder')
    await sleep(500)
    await client.evaluate("document.querySelector('.part-builder-modal .su-accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'sheet part created')
    await sleep(1600)
    await fit(client)
    await client.evaluate("document.querySelector('[data-tab=\"sheet\"]')?.click()")
    await sleep(350)
    await shot(client, `loc-${language}-sheet.png`)

    await client.evaluate("document.querySelector('[data-command=\"sheetLabel\"]')?.click()")
    await sleep(1500)
    await fit(client)
    await client.evaluate("document.querySelector('[data-tab=\"sheet\"]')?.click()")
    await sleep(350)
    await shot(client, `loc-${language}-sheet-flat.png`)

    // A second sheet-metal part: the same bracket with four mounting holes.
    await client.send('Page.reload', { ignoreCache: true })
    await waitFor(async () => await client.evaluate("!!document.querySelector('.start-screen')"), 'start again', 15000)
    await sleep(500)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace again')
    await sleep(650)
    await client.evaluate("document.querySelector('[data-tab=\"sheet\"]')?.click()")
    await sleep(350)
    await client.evaluate("document.querySelector('[data-command=\"templateLabel\"]')?.click()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.part-builder-modal')"), 'sheet builder 2')
    await sleep(450)
    await client.evaluate(`(() => {
      const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
      const input=inputs[inputs.length-1]
      if(!input) return false
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, '4')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      input.blur()
      return true
    })()`)
    await sleep(700)
    await client.evaluate("document.querySelector('.part-builder-modal .su-accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.part-builder-modal')")), 'four-hole sheet part')
    await sleep(1700)
    await fit(client)
    await client.evaluate("document.querySelector('[data-tab=\"sheet\"]')?.click()")
    await sleep(350)
    await shot(client, `loc-${language}-sheet-holes.png`)

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(port)
    log('done', language)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
  }
}
process.exit(0)
