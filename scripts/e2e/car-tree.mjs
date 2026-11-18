import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
const port = 9411; const dir = join(root,'docs','screenshots'); mkdirSync(dir,{recursive:true})
const sleep = ms => new Promise(r=>setTimeout(r,ms)); let client
const shot = async (name) => { await sleep(500); const r = await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); writeFileSync(join(dir,name),Buffer.from(r.data,'base64')); log('shot',name) }
try {
  const one = await launch(port,'car-tree'); client = one.client
  await waitFor(async()=>(await client.evaluate('document.body.innerText.length'))>200,'ready'); await sleep(700)
  await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
  await waitFor(async()=>!(await client.evaluate("!!document.querySelector('.start-screen')")),'workspace')
  await client.evaluate("(() => { const hit=[...document.querySelectorAll('.browser-toolbar button')].find(b=>/bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
  await waitFor(async()=>await client.evaluate("!!document.querySelector('.library-modal')"),'library'); await sleep(500)
  const inserted = await client.evaluate(`(() => { const card=[...document.querySelectorAll('.library-preset')].find(el=>/sporta automa/i.test(el.innerText||'')); const button=card&&[...card.querySelectorAll('button')].find(b=>/ievietot/i.test(b.innerText||'')); button?.click(); return !!button })()`)
  await sleep(3500)
  const steps = await client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map(e=>e.innerText.trim()))()")
  log('steps', steps.length)
  await client.evaluate("(() => { const hit=[...document.querySelectorAll('.viewport-toolbar button')].find(b=>/ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
  await sleep(1800)
  await shot('62-automasina-modelis.png')
  await client.evaluate("(() => { const p=document.querySelector('.properties-panel'); if(p){p.scrollTop=p.scrollHeight} return p?p.scrollTop:null })()")
  await sleep(500)
  await shot('62-automasina-feature-tree.png')
  await exitChild(one.child,0); process.exit(inserted && steps.length>=10?0:1)
} catch(e){ log('FAIL',String(e)); process.exit(1) }
