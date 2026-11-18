import { launch, waitFor, exitChild, log } from './lib.mjs'

const port = Number(process.argv[2] ?? 9530)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const clickButton = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('button')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)
const state = () => client.evaluate('window.symcadDebugState?.() ?? null')

try {
  const one = await launch(port, 'square-prism')
  client = one.client
  await waitFor(async () => (await client.evaluate('document.body.innerText.length')) > 200, 'app ready')
  await sleep(1200)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async () => !(await client.evaluate("!!document.querySelector('.start-screen')")), 'workspace', 30000)
  await sleep(1200)
  await clickCommand('^Cietvielas$')
  await sleep(300)
  log('prism', await clickCommand('^Prizma$'))
  await sleep(1500)
  log('initial sides', await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
  for (let index = 0; index < 6; index += 1) {
    const value = Number(await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
    if (value <= 4) break
    await client.evaluate("document.querySelector('button[aria-label=\"Skaldnes -\"]')?.click()")
    await sleep(250)
  }
  log('final sides', await client.evaluate("document.querySelector('input[aria-label=\"Skaldnes\"]')?.value"))
  log('create', await clickButton('Izveidot detaļu'))
  await waitFor(async () => (await state())?.length > 0, 'part', 20000)
  await sleep(1000)
  log('state', JSON.stringify(await state()))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
