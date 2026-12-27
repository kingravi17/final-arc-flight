// Check both disabled worker registration and an exception on worker access.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const base=process.argv[2]||'http://127.0.0.1:8789'
const browser=await chromium.launch({channel:'msedge'})
try{
 for(const denied of [false,true]){
   const p=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},hasTouch:true,isMobile:true})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.route('**/*',r=>r.request().method()==='GET'?r.continue():r.abort())
   await p.addInitScript(denied=>{
     localStorage.setItem('shareFlights13','false')
     if(denied)Object.defineProperty(navigator,'serviceWorker',{get(){throw new Error('blocked by webview')}})
   },denied)
   await p.goto(base+'/refresh?mission=storm',{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#startMission',{timeout:16000})
   assert.match(await p.innerText('h2'),/black squall/i)
   assert.match(await p.innerText('.brand'),/30\.1\.0/)
   assert.deepEqual(errors,[])
   console.log('PASS',denied?'denied worker access':'blocked worker registration')
   await p.close()
 }
}finally{await browser.close()}
