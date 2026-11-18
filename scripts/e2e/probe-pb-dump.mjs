import { launch, waitFor, exitChild, log } from './lib.mjs'

const port = Number(process.argv[2] ?? 9520)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let client

const clickCommand = (pattern) => client.evaluate(`(() => {
  const re = new RegExp(${JSON.stringify(pattern)}, 'i')
  const hit = [...document.querySelectorAll('.su-commandbar-button, .workspace-tab')].find((b) => re.test((b.innerText || '').trim()))
  if (!hit) return false
  hit.click()
  return true
})()`)

try {
  const one = await launch(port, 'pb-dump')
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
  log('inputs', JSON.stringify(await client.evaluate(`(() => [...document.querySelectorAll('input')].map((i) => ({ label: i.getAttribute('aria-label'), value: i.value, type: i.type })))()`)))
  log('labels', JSON.stringify(await client.evaluate(`(() => [...document.querySelectorAll('.pb-field > span:first-child')].map((s) => s.innerText.trim()))()`)))
  log('buttons', JSON.stringify(await client.evaluate(`(() => [...document.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label')))()`)))
  await exitChild(one.child, 0)
  process.exit(0)
} catch (error) {
  log('FAIL', String(error?.stack ?? error))
  process.exit(1)
}
