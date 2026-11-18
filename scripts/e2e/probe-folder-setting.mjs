import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, killApp, log, root } from './lib.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client
const exists = (s) => client.evaluate(`Boolean(document.querySelector(${JSON.stringify(s)}))`)
const click = (s) => client.evaluate(`(() => { const h=document.querySelector(${JSON.stringify(s)}); h?.click(); return Boolean(h) })()`)

try {
  const one = await launch(9857, 'folder-setting')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'ready')
  await sleep(700)
  await client.evaluate("(() => { const s=document.querySelector('.start-nav-language select'); const set=Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype,'value').set; set.call(s,'lv'); s.dispatchEvent(new Event('change',{bubbles:true})); return true })()")
  await sleep(500)
  await click('.start-card.primary')
  await waitFor(async () => !(await exists('.start-screen')), 'workspace')
  await sleep(600)
  await client.evaluate("(() => { document.querySelector('.avatar-button')?.click(); return true })()")
  await waitFor(async () => await exists('.settings-modal'), 'settings')
  await sleep(500)
  const opened = await client.evaluate("(() => { const items=[...document.querySelectorAll('.settings-nav button')]; const hit=items.find((b)=>/Faili|Files/i.test(b.innerText||'')); hit?.click(); return Boolean(hit) })()")
  log('files section opened', opened)
  await sleep(600)
  const card = await client.evaluate("(() => { const card=[...document.querySelectorAll('.settings-modal *')].find((el)=>el.children.length===0 && /Noklusējuma mape/i.test(el.innerText||'')); return card ? card.innerText : null })()")
  log('folder card', JSON.stringify(card))
  const folder = await client.evaluate('window.symcad.getDefaultFolder()')
  log('default folder', folder)
  await sleep(400)
  const shot = await client.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  writeFileSync(join(root, 'docs', 'screenshots', '124-nokluseguma-mape.png'), Buffer.from(shot.data, 'base64'))
  await client.evaluate('window.close()').catch(() => undefined)
  await sleep(500)
  await exitChild(one.child, 1200)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error))
  killApp(9857)
  process.exit(1)
}
