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
  await sleep(600)
  const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(dir, file), Buffer.from(result.data, 'base64'))
  log('shot', file)
}
const click = (client, selector) => client.evaluate(`(() => { const hit=document.querySelector(${JSON.stringify(selector)}); hit?.click(); return Boolean(hit) })()`)
const exists = (client, selector) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`)
const clickTab = (client, tab) => click(client, `[data-tab="${tab}"]`)
const clickCommand = (client, key) => click(client, `[data-command="${key}"]`)
const fit = async (client) => {
  await clickTab(client, 'tools')
  await sleep(220)
  await clickCommand(client, 'fitView')
  await sleep(1600)
}
const reset = async (client) => {
  await client.send('Page.reload', { ignoreCache: true })
  await waitFor(async () => await exists(client, '.start-screen'), 'start', 15000)
  await sleep(500)
  await click(client, '.start-card.primary')
  await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
  await sleep(650)
}
const createBox = async (client) => {
  await clickTab(client, 'solid')
  await sleep(220)
  await clickCommand(client, 'primitiveBox')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'box builder')
  await sleep(300)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'box')
  await sleep(1200)
  await fit(client)
}
const createThread = async (client) => {
  await clickTab(client, 'solid')
  await sleep(220)
  await clickCommand(client, 'thread')
  await waitFor(async () => await exists(client, '.part-builder-modal'), 'thread builder')
  await sleep(300)
  await click(client, '.pb-nav [data-kind="bolt"]')
  await sleep(220)
  await click(client, '.part-builder-modal .su-accent')
  await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'bolt')
  await sleep(1400)
  await fit(client)
}
const setProp = async (client, name, value) => {
  const ok = await client.evaluate(`(() => {
    const input=document.querySelector('[data-property="${name}"] input')
    if(!input) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.blur()
    return true
  })()`)
  await sleep(260)
  return ok
}
const setField = async (client, key, value) => {
  const ok = await client.evaluate(`(() => {
    const input=document.querySelector('[data-field="${key}"]')
    if(!input) return false
    const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
    setter.call(input, ${JSON.stringify(String(value))})
    input.dispatchEvent(new Event('input',{bubbles:true}))
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.blur()
    return true
  })()`)
  await sleep(350)
  return ok
}

for (let index = 0; index < list.length; index += 1) {
  const language = list[index]
  const port = 9560 + index
  let client
  let child
  try {
    const one = await launch(port, `fix-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const select=document.querySelector('.start-nav-language select')
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(select, ${JSON.stringify(language)})
      select.dispatchEvent(new Event('change',{bubbles:true}))
      return true
    })()`)
    await sleep(650)

    // Two different hole positions: one plain, one threaded.
    await reset(client)
    await createBox(client)
    await clickTab(client, 'solid')
    await sleep(220)
    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole plain')
    await sleep(300)
    const plainFields = [await setField(client, 'offsetX', -20), await setField(client, 'offsetZ', -10)]
    await sleep(450)
    await shot(client, `loc-${language}-hole-plain.png`)
    log('hole plain fields', language, JSON.stringify(plainFields))
    await click(client, '.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
    await sleep(400)

    await clickCommand(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole threaded')
    await sleep(300)
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(300)
    const holeFields = [await setField(client, 'offsetX', 20), await setField(client, 'offsetZ', 10)]
    await sleep(500)
    await shot(client, `loc-${language}-hole-threaded.png`)
    log('hole threaded fields', language, JSON.stringify(holeFields))
    await click(client, '.solid-feature-foot .sf-btn:not(.accent):not(.danger)')
    await sleep(400)

    // Mirror an off-centre box so both halves are visible.
    await reset(client)
    await createBox(client)
    await clickTab(client, 'solid')
    await sleep(220)
    const moved = await setProp(client, 'position-x', 30)
    await clickCommand(client, 'mirrorSolid')
    await sleep(400)
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.pattern-count-chips button')].find((x)=>x.innerText.trim()==='2'); b?.click(); return true })()")
    await sleep(900)
    await fit(client)
    await shot(client, `loc-${language}-mirror.png`)
    log('mirror moved', language, moved)

    // Box with two screws, checking every position write.
    await reset(client)
    await createBox(client)
    await createThread(client)
    const p1 = [await setProp(client, 'position-x', -20), await setProp(client, 'position-y', 20), await setProp(client, 'position-z', -15)]
    await createThread(client)
    const p2 = [await setProp(client, 'position-x', 20), await setProp(client, 'position-y', 20), await setProp(client, 'position-z', 15)]
    await sleep(400)
    await fit(client)
    await shot(client, `loc-${language}-assembly-box-screws.png`)
    log('screw positions', language, JSON.stringify({ p1, p2 }))

    await client.evaluate('window.close()').catch(() => undefined)
    await sleep(400)
    const exitCode = await exitChild(child, 8000)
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
