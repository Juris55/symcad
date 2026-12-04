import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/**
 * Localized screenshots for the Advanced tools manual and the Updates settings.
 *
 * The advanced dialog has thirteen tabs; each one gets a capture in the
 * reader's language, with the English copy kept as the static fallback.
 */
const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const TABS = ['exchange', 'drawings', 'kinematics', 'fea', 'standards', 'fits', 'ai', 'config', 'surface', 'script', 'history', 'tnp']

const setLanguage = (client, language) => client.evaluate(`(() => {
  const select = document.querySelector('.start-nav-language select')
  if (!select) return false
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
  setter.call(select, ${JSON.stringify(language)})
  select.dispatchEvent(new Event('change', { bubbles: true }))
  return true
})()`)

const writeImage = (language, key, buffer) => {
  writeFileSync(join(dir, `loc-${language}-adv-${key}.png`), buffer)
  if (language === 'en') writeFileSync(join(dir, `adv-${key}.png`), buffer)
  log(language, 'shot', key, `${buffer.length} bytes`)
}

const panelShot = async (client, language, key) => {
  const rect = await client.evaluate(`(() => {
    const panel = document.querySelector('[role="dialog"] > div, [role="dialog"] > section')
    if (!panel) return null
    const box = panel.getBoundingClientRect()
    return { x: Math.max(0, box.x - 6), y: Math.max(0, box.y - 6), width: Math.min(window.innerWidth, box.width + 12), height: Math.min(window.innerHeight, box.height + 12) }
  })()`)
  if (!rect) throw new Error('no dialog panel for ' + key)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, clip: { ...rect, scale: 1 } })
  writeImage(language, key, Buffer.from(result.data, 'base64'))
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9560 + index
  let client
  let child
  try {
    const one = await launch(port, `advanced-manual-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready', 60000)
    await sleep(700)
    await setLanguage(client, language)
    await sleep(900)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 60000)
    await sleep(900)
    await client.evaluate(`document.querySelector('[data-tab="tools"]')?.click()`)
    await sleep(400)
    await client.evaluate(`document.querySelector('[data-command="advancedTools"]')?.click()`)
    await waitFor(async () => await client.evaluate(`!!document.querySelector('[role="dialog"]')`), 'advanced dialog', 30000)
    await sleep(1000)
    for (const tab of TABS) {
      await client.evaluate(`document.querySelector('[role="dialog"] nav button[data-tab-key="${tab}"]')?.click()`)
      await sleep(800)
      await client.evaluate(`(() => { const pane = document.querySelector('[role="dialog"] [data-adv-pane]'); if (pane) pane.scrollTop = 0 })()`)
      await sleep(250)
      await panelShot(client, language, tab === 'exchange' ? 'overview' : tab)
      if (tab === 'exchange') await panelShot(client, language, 'exchange')
    }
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
