import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

/** Check the first tutorial and the new hinge/hole chapters in all 8 languages. */
const dir = join(root, 'docs', 'screenshots')
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const languages = process.argv.slice(2).filter((value) => /^(lv|ru|en|de|uk|lt|et|kk)$/.test(value))
const list = languages.length ? languages : ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']
const topics = [
  { id: 'first-steps', steps: 37, image: true },
  { id: 'whats-new-01376', steps: 16, image: true },
  { id: 'reference-drawing', steps: 7, image: true },
  { id: 'hinges', steps: 5, image: true },
  { id: 'hole-thread-mark', steps: 5, image: true },
  { id: 'hole-remove', steps: 4, image: true },
]

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9580 + index
  let client
  let child
  try {
    const one = await launch(port, `manual-check-${language}`)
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
    await client.evaluate("(() => { const buttons=[...document.querySelectorAll('.titlebar-right .launch-button')]; buttons[1]?.click(); return buttons.length })()")
    await waitFor(async () => await client.evaluate("!!document.querySelector('.tutorial-center')"), 'tutorial', 15000)
    await sleep(700)

    const results = []
    for (const topic of topics) {
      await client.evaluate(`document.querySelector('[data-topic=${JSON.stringify(topic.id)}]')?.click()`)
      await sleep(600)
      const info = await client.evaluate(`(() => {
        const page = document.querySelector('.tutorial-page')
        const gallery = [...document.querySelectorAll('.tutorial-gallery img')]
        return {
          title: document.querySelector('.tutorial-page-head h2')?.innerText ?? '',
          steps: page?.querySelectorAll('.tutorial-steps li').length ?? 0,
          images: gallery.length,
          broken: gallery.filter((img) => !img.naturalWidth).length,
          rawKeys: /tutorial\\.|start\\.tutorial|s_first|st_first/.test(page?.innerText ?? ''),
          sources: gallery.map((img) => img.getAttribute('src')?.split('/').pop() ?? ''),
        }
      })()`)
      if (!info.title || !info.steps || info.broken || info.rawKeys) throw new Error(`${topic.id}: ${JSON.stringify(info)}`)
      if (topic.image && !info.images) throw new Error(`${topic.id}: no image`)
      results.push({ id: topic.id, ...info })
    }
    const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-tutorial-first.png`), Buffer.from(shot.data, 'base64'))
    log(language, 'PASS', JSON.stringify(results.map((entry) => ({
      id: entry.id, title: entry.title, steps: entry.steps, images: entry.images, sources: entry.sources.slice(0, 1),
    }))))
    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(350)
    const exitCode = await exitChild(child, 7000)
    if (exitCode === 'timeout') killApp(port)
  } catch (error) {
    log('FAIL', language, String(error))
    if (client) { try { log('body', await client.evaluate('document.body.innerText.slice(-600)')) } catch { /* ignore */ } }
    if (client) { try { await client.evaluate('window.close()') } catch { /* ignore */ } }
    if (child) await exitChild(child, 2500)
    killApp(port)
    process.exitCode = 1
  }
}

process.exit(process.exitCode ?? 0)
