import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/** Localized captures of the new catalogue, material, fittings, part and cut-list chapters. */
const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const writeImage = (language, key, buffer) => {
  writeFileSync(join(dir, `loc-${language}-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `${key}.png`), buffer)
  log(language, 'shot', key, `${buffer.length} bytes`)
}

const clip = async (client, selector) => {
  const rect = await client.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return null
    el.scrollIntoView({ block: 'center' })
    const box = el.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('missing ' + selector)
  await sleep(350)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  return Buffer.from(result.data, 'base64')
}

const dialogClip = async (client) => {
  const rect = await client.evaluate(`(() => {
    const panel = document.querySelector('[role="dialog"] > div, [role="dialog"] > section')
    if (!panel) return null
    const box = panel.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no dialog')
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  return Buffer.from(result.data, 'base64')
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9600 + index
  let client
  let child
  try {
    const one = await launch(port, `furniture-manual-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(700)
    await client.evaluate(`(() => {
      const select = document.querySelector('.start-nav-language select')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(900)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 60000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="manufacturingProject"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'project dialog', 30000)
    await sleep(800)
    await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="project"]')?.click()`)
    await sleep(900)
    writeImage(language, 'mfg-catalog', await clip(client, '[data-furniture-catalog]'))
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-project-kind]')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'kitchen')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      document.querySelector('[data-project-create]')?.click()
      return true
    })()`)
    await sleep(3000)
    await client.evaluate(`document.querySelector('[data-project-material]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    writeImage(language, 'mfg-materials', await dialogClip(client))
    await client.evaluate(`document.querySelector('[data-hardware-options]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    writeImage(language, 'mfg-fittings', await clip(client, '[data-hardware-list]'))
    await client.evaluate(`document.querySelector('[data-part-editor]')?.scrollIntoView({ block: 'center' })`)
    await sleep(600)
    await client.evaluate(`document.querySelector('[data-part-add-part]')?.click()`)
    await sleep(900)
    writeImage(language, 'mfg-part-ops', await clip(client, '[data-part-editor]'))
    await client.evaluate(`(() => {
      const select = document.querySelector('[data-project-output]')
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, 'cutService')
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(500)
    await client.evaluate(`document.querySelector('[data-project-create]')?.click()`)
    await sleep(2800)
    writeImage(language, 'mfg-cutlayout', await clip(client, '[data-cutlayout-preview]'))
    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 8000)
    if (exitCode === 'timeout') killApp(port)
  } catch (error) {
    log('FAIL', language, String(error?.stack || error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 3000)
    killApp(port)
    process.exitCode = 1
  }
}
process.exit(process.exitCode ?? 0)
