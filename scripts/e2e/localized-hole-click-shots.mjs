/**
 * Captures the click-to-place hole dialog (preview + hole list + edge
 * distances + quick thread) in every interface language.
 *
 *   node scripts/e2e/localized-hole-click-shots.mjs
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
const setField = (client, selector, value) => client.evaluate(`(() => {
  const input=document.querySelector(${JSON.stringify(selector)})
  if(!input) return false
  input.focus()
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
  setter.call(input, ${JSON.stringify(String(value))})
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))
  input.blur(); return true
})()`)
const viewportClick = async (client, fx, fy) => {
  const rect = await client.evaluate(`(() => { const el=document.querySelector('.viewport canvas, .viewport'); if(!el) return null; const r=el.getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height } })()`)
  if (!rect) return false
  const x = rect.x + rect.w * fx
  const y = rect.y + rect.h * fy
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 })
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 })
  await sleep(700)
  return true
}

for (let index = 0; index < languages.length; index += 1) {
  const language = languages[index]
  const port = 9880 + index
  let client
  let child
  try {
    const one = await launch(port, `hole-click-${language}`)
    client = one.client
    child = one.child
    await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
    await sleep(650)
    await client.evaluate(`(() => {
      const select=document.querySelector('.start-nav-language select')
      const setter=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set
      setter.call(select, ${JSON.stringify(language)}); select.dispatchEvent(new Event('change',{bubbles:true})); return true
    })()`)
    await sleep(550)
    await click(client, '.start-card.primary')
    await waitFor(async () => !(await exists(client, '.start-screen')), 'workspace')
    await sleep(650)

    await click(client, '[data-tab="solid"]')
    await sleep(300)
    await cmd(client, 'primitiveBox')
    await waitFor(async () => await exists(client, '.part-builder-modal'), 'builder')
    await sleep(400)
    await client.evaluate(`(() => {
      const inputs=[...document.querySelectorAll('.part-builder-modal .pb-field input')]
      const values=[120,20,80]
      inputs.slice(0,3).forEach((input,index)=>{ input.focus(); const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; set.call(input,String(values[index])); input.dispatchEvent(new Event('input',{bubbles:true})); input.dispatchEvent(new Event('change',{bubbles:true})); input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); input.blur() })
      return inputs.length
    })()`)
    await sleep(1600)
    await click(client, '.part-builder-modal .su-accent')
    await waitFor(async () => !(await exists(client, '.part-builder-modal')), 'plate')
    await sleep(1100)
    await click(client, '[data-tab="tools"]')
    await sleep(300)
    await cmd(client, 'fitView')
    await sleep(1700)
    await click(client, '[data-tab="solid"]')
    await sleep(300)
    await cmd(client, 'hole')
    await waitFor(async () => await exists(client, '.solid-feature-layer'), 'hole dialog')
    await sleep(700)
    await viewportClick(client, 0.5, 0.48)
    await sleep(700)
    await setField(client, '.solid-hole-edges .solid-feature-field:nth-child(1) input', 30)
    await setField(client, '.solid-hole-edges .solid-feature-field:nth-child(3) input', 20)
    await sleep(450)
    await client.evaluate("(() => { const b=document.querySelectorAll('.solid-tabs button')[2]; b?.click(); return Boolean(b) })()")
    await sleep(350)
    await client.evaluate("document.querySelector('.solid-feature-check input')?.click()")
    await sleep(400)
    await client.evaluate("(() => { const b=[...document.querySelectorAll('.solid-thread-quick button')].find((el)=>el.innerText.trim()==='M8'); b?.click(); return Boolean(b) })()")
    await sleep(600)
    // Show the blind-hole controls too: depth and the top/bottom choice.
    await client.evaluate("(() => { const b=document.querySelectorAll('.solid-tabs button')[1]; b?.click(); return Boolean(b) })()")
    await sleep(350)
    await client.evaluate(`(() => {
      const labels=[...document.querySelectorAll('.solid-feature-check')]
      const through=labels.find((label)=>/Cauri|Through/i.test(label.innerText||''))
      through?.querySelector('input')?.click()
      return labels.map((label)=>label.innerText)
    })()`)
    await sleep(500)
    await client.evaluate(`(() => {
      const input=document.querySelector('[data-field="depth"]')
      if(!input) return false
      input.focus()
      const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
      setter.call(input, '10')
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      return true
    })()`)
    await sleep(900)
    // Show the bolt circle: eight holes at a fixed radius from the centre.
    await client.evaluate("(() => { const b=document.querySelectorAll('.solid-tabs button')[0]; b?.click(); return Boolean(b) })()")
    await sleep(350)
    await client.evaluate(`(() => {
      const inputs=[...document.querySelectorAll('.solid-ring-grid input')]
      if(inputs.length < 2) return false
      const values=['8','30']
      inputs.slice(0,2).forEach((input,index)=>{
        input.focus()
        const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
        setter.call(input, values[index])
        input.dispatchEvent(new Event('input',{bubbles:true}))
        input.dispatchEvent(new Event('change',{bubbles:true}))
      })
      return true
    })()`)
    await sleep(500)
    await client.evaluate("(() => { const b=document.querySelector('.solid-ring-grid .sf-btn'); b?.click(); return Boolean(b) })()")
    await sleep(1100)
    await client.evaluate("(() => { window.dispatchEvent(new Event('resize')); return true })()")
    await sleep(500)
    const result = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(dir, `loc-${language}-hole-click-place.png`), Buffer.from(result.data, 'base64'))
    log('shot', language)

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

