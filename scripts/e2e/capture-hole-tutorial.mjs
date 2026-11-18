import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/** Capture the new yellow-circle thread marking and the hole-removal button. */
const dir = join(root, 'assets', 'tutorial')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

const openSolid = (client) => client.evaluate(`(() => {
  const re = /Cietvielas|^Solid$|Volumenkörper|Festkörper|Тверд|Тверде|^Тіло$|Kietas|Tahke|Tahkis|Қатты/i
  const tab = [...document.querySelectorAll('.workspace-tab')].find((entry) => re.test((entry.innerText || '').trim()))
  tab?.click()
  return tab ? tab.innerText.trim() : null
})()`)
const clickCommand = (client, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickButton = (client, pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9600 + index
  let client
  let child
  try {
    const one = await launch(port, `hole-manual-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const select = document.querySelector('.start-nav-language select')
      if (!select) return false
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
    await sleep(700)
    await client.evaluate("document.querySelector('.start-card.primary')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
    await sleep(700)

    await openSolid(client)
    await sleep(250)
    await clickCommand(client, '^Kaste$|^Box$|^Quader$|^Куб$|^Коробка$|^Dėžė$|^Kubas$|^Kast$|^Kuup$|^Қорап$')
    await sleep(1200)
    await clickButton(client, 'Izveidot detaļu|Create part|Teil erstellen|Создать деталь|Створити деталь|Sukurti detalę|Loo detail|Бөлшек жасау')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.tree-mesh-name')"), 'box', 20000)
    await sleep(800)

    await openSolid(client)
    await sleep(250)
    await clickCommand(client, '^Caurums$|^Hole$|^Bohrung$|^Отверстие$|^Отвір$|^Skylė$|^Ava$|^Auk$|^Тесік$|^Саңылау$')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole', 15000)
    await sleep(900)
    await client.evaluate("document.querySelector('.solid-ring-grid .sf-btn')?.click()")
    await sleep(600)
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn.accent')?.click()")
    await waitFor(async () => !(await client.evaluate("!!document.querySelector('.solid-feature-layer')")), 'holes', 180000)
    await sleep(1600)

    // Thread chapter: open the command and mark two holes.
    await openSolid(client)
    await sleep(250)
    await clickCommand(client, '^Vītne$|^Thread$|^Gewinde$|^Резьба$|^Різьба$|^Sriegis$|^Keere$|^Бұранда$')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'thread', 15000)
    await sleep(900)
    await client.evaluate("(() => { const rows=[...document.querySelectorAll('[data-thread-row]')].slice(0,2); for (const row of rows) row.querySelector('.solid-hole-main')?.click(); return rows.length })()")
    await sleep(600)
    const threadShot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-hole-thread-mark.png`), Buffer.from(threadShot.data, 'base64'))
    if (language === 'en') writeFileSync(join(dir, 'hole-thread-mark.png'), Buffer.from(threadShot.data, 'base64'))

    // Hole chapter: close Thread, open Hole, show the remove button and rows.
    await client.evaluate("document.querySelector('.solid-feature-foot .sf-btn:not(.accent)')?.click()")
    await sleep(500)
    await openSolid(client)
    await sleep(250)
    await clickCommand(client, '^Caurums$|^Hole$|^Bohrung$|^Отверстие$|^Отвір$|^Skylė$|^Ava$|^Auk$|^Тесік$|^Саңылау$')
    await waitFor(async () => await client.evaluate("!!document.querySelector('.solid-feature-layer')"), 'hole 2', 15000)
    await sleep(900)
    const holeShot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-hole-remove.png`), Buffer.from(holeShot.data, 'base64'))
    if (language === 'en') writeFileSync(join(dir, 'hole-remove.png'), Buffer.from(holeShot.data, 'base64'))
    log(language, 'shots', JSON.stringify(await client.evaluate(`(() => ({
      threadRows: document.querySelectorAll('.solid-hole-row').length,
      remove: [...document.querySelectorAll('button')].some((b) => /noņemt operāciju|remove feature|funktion entfernen|удалить операцию|видалити операцію|pašalinti operaciją|eemalda toiming|операцияны жою/i.test(b.innerText || '')),
    }))()`)))

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(350)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(port)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
    process.exitCode = 1
  }
}

process.exit(process.exitCode ?? 0)
