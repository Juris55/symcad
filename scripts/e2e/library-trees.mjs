import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
const port = 9409; const dir = join(root,'docs','screenshots'); mkdirSync(dir,{recursive:true})
const sleep = ms => new Promise(r=>setTimeout(r,ms)); let client
try {
  const one = await launch(port,'library-trees'); client = one.client
  await waitFor(async()=>(await client.evaluate('document.body.innerText.length'))>200,'ready'); await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async()=>!(await client.evaluate("!!document.querySelector('.start-screen')")),'workspace')
  await client.evaluate("(() => { const hit=[...document.querySelectorAll('.browser-toolbar button')].find(b=>/bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.library-modal')"),'library'); await sleep(500)
  const state = await client.evaluate("(() => ({ cards: document.querySelectorAll('.library-preset').length, badges: [...document.querySelectorAll('.library-tree-badge')].map(e=>e.innerText.trim()), titles: [...document.querySelectorAll('.library-presets-title')].map(e=>e.innerText.trim()) }))()")
  log('library state', JSON.stringify(state))
  const res = await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
  writeFileSync(join(dir,'61-biblioteka-visi-koki.png'),Buffer.from(res.data,'base64'))
  await exitChild(one.child,0)
  process.exit(state.cards === 15 && state.badges.length === 15 ? 0 : 1)
} catch(e){ log('FAIL',String(e)); process.exit(1) }

