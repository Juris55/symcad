import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
const port=9413; const dir=join(root,'docs','screenshots'); mkdirSync(dir,{recursive:true})
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let client
const shot=async n=>{await sleep(500);const r=await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(dir,n),Buffer.from(r.data,'base64'));log('shot',n)}
try{
 const one=await launch(port,'truck-tree'); client=one.client
 await waitFor(async()=>(await client.evaluate('document.body.innerText.length'))>200,'ready'); await sleep(700)
 await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
 await waitFor(async()=>!(await client.evaluate("!!document.querySelector('.start-screen')")),'workspace')
 await client.evaluate("(() => { const hit=[...document.querySelectorAll('.browser-toolbar button')].find(b=>/bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
 await waitFor(async()=>await client.evaluate("!!document.querySelector('.library-modal')"),'library'); await sleep(500)
 const clicked=await client.evaluate(`(() => { const card=[...document.querySelectorAll('.library-preset')].find(el=>/oshkosh/i.test(el.innerText||'')); const button=card&&[...card.querySelectorAll('button')].find(b=>/ievietot/i.test(b.innerText||'')); button?.click(); return !!button })()`)
 log('clicked',clicked)
 await waitFor(async()=>await client.evaluate("!!document.querySelector('.ft-row')"),'truck tree',90000)
 await sleep(2500)
 const rows=await client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map(e=>e.innerText.trim()))()")
 log('rows',JSON.stringify(rows))
 await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', bubbles: true })); return true })()")
 await sleep(2000)
 for(let i=0;i<4;i++){ await client.evaluate("(() => { const hit=[...document.querySelectorAll('.viewport-toolbar button')].find(b=>/att.lin|zoom out/i.test(b.title)); hit?.click(); return !!hit })()"); await sleep(200) }
 await sleep(1500)
 await shot('63-oshkosh-stl.png')
 await client.evaluate("(() => { document.querySelector('.ft-row .ft-main')?.click(); return true })()")
 await sleep(500)
 const params=await client.evaluate("(() => [...document.querySelectorAll('.ft-params input')].map(e=>e.getAttribute('aria-label')))()")
 log('params',JSON.stringify(params))
 const changed=await client.evaluate(`(async () => { const input=[...document.querySelectorAll('.ft-params input')].find(el=>/length/i.test(el.getAttribute('aria-label')||'')); if(!input) return false; input.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(input,'700'); input.dispatchEvent(new Event('input',{bubbles:true})); input.blur(); return true })()`)
 await sleep(2500)
 await shot('64-oshkosh-stl-tree.png')
 log('changed',changed, params.length)
 await exitChild(one.child,0); process.exit(clicked&&rows.length>=1?0:1)
}catch(e){log('FAIL',String(e));process.exit(1)}
