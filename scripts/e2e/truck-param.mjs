import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, waitFor, exitChild, log, root } from './lib.mjs'
const port=9415;const dir=join(root,'docs','screenshots');mkdirSync(dir,{recursive:true})
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let client
const shot=async n=>{await sleep(500);const r=await client.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});writeFileSync(join(dir,n),Buffer.from(r.data,'base64'));log('shot',n)}
try{
 const one=await launch(port,'truck-param');client=one.client
 await waitFor(async()=>(await client.evaluate('document.body.innerText.length'))>200,'ready');await sleep(700)
 await client.evaluate("(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true })()")
 await waitFor(async()=>!(await client.evaluate("!!document.querySelector('.start-screen')")),'workspace')
 await client.evaluate("(() => { const hit=[...document.querySelectorAll('.browser-toolbar button')].find(b=>/bibliot/i.test(b.title)); hit?.click(); return !!hit })()")
 await waitFor(async()=>await client.evaluate("!!document.querySelector('.library-modal')"),'library');await sleep(500)
 const clicked=await client.evaluate(`(() => { const card=[...document.querySelectorAll('.library-preset')].find(el=>/parametrisks koks/i.test(el.innerText||'')); const b=card&&[...card.querySelectorAll('button')].find(x=>/ievietot/i.test(x.innerText||'')); b?.click(); return !!b })()`)
 await waitFor(async()=>await client.evaluate("!!document.querySelector('.ft-row')"),'tree',30000);await sleep(1500)
 const rows=await client.evaluate("(() => [...document.querySelectorAll('.ft-row .ft-name')].map(e=>e.innerText.trim()))()")
 log('rows',rows.length,JSON.stringify(rows.slice(0,8)))
 await client.evaluate("(() => { const hit=[...document.querySelectorAll('.viewport-toolbar button')].find(b=>/ietilpin|fit/i.test(b.title)); hit?.click(); return !!hit })()")
 await sleep(2000)
 await shot('65-oshkosh-parametrisks.png')
 // edit the first wheel-arch hole diameter
 const changed=await client.evaluate(`(async () => {
   const row=[...document.querySelectorAll('.ft-row')].find(r=>/Caurums/i.test(r.innerText||''))
   if(!row) return false
   ;[...row.querySelectorAll('button')][0]?.click()
   await new Promise(r=>setTimeout(r,300))
   const input=[...document.querySelectorAll('.ft-params input')].find(el=>/diameter/i.test(el.getAttribute('aria-label')||''))
   if(!input) return false
   input.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set
   setter.call(input,'130'); input.dispatchEvent(new Event('input',{bubbles:true})); input.blur(); return true
 })()`)
 await sleep(2500)
 await client.evaluate("(() => { const p=document.querySelector('.properties-panel'); if(p){p.scrollTop=p.scrollHeight} return true })()")
 await sleep(400)
 await shot('66-oshkosh-parametrs-urbums.png')
 log('changed',changed)
 await exitChild(one.child,0);process.exit(clicked&&rows.length>10&&changed?0:1)
}catch(e){log('FAIL',String(e));process.exit(1)}
