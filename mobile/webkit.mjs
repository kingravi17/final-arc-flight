import {webkit} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b=await webkit.launch({headless:true})
try{
 const base='https://appassets.androidplatform.net'
 const folder=process.argv[2]
 const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(15000)
 const mime={html:'text/html',js:'application/javascript',woff2:'font/woff2',jpg:'image/jpeg',webp:'image/webp',css:'text/css',json:'application/json',png:'image/png',txt:'text/plain',wav:'audio/wav',mp3:'audio/mpeg'}
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
   const u=new URL(r.request().url()),n=u.pathname.slice(1)||'index.html'
   if(u.origin===base && fs.existsSync(folder+'/'+n))return r.fulfill({body:fs.readFileSync(folder+'/'+n),contentType:mime[n.split('.').pop()]||'application/octet-stream'})
   return r.abort()
 })
 await p.addInitScript(()=>{
   window.note=[]
   window.webkit={messageHandlers:{finalarc:{postMessage:m=>note.push(JSON.parse(m).type)}}}
   Object.defineProperty(navigator,'onLine',{get:()=>false})
 })
 await p.goto(base+'/',{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#play')
 console.log('brand',await p.innerText('.brand'),'hidden',await p.isHidden('#install'),'WebGL2',await p.evaluate(()=>!!document.createElement('canvas').getContext('webgl2')))
 await p.goto(base+'/?test=1#wave',{waitUntil:'domcontentloaded'})
 await p.waitForSelector('#launch26')
 assert.match(await p.innerText('.op26-brief h2'),/Runway closed/i)
 for(const [code,title] of [['reject','Touch and go'],['tower','Late clearance']]){
   assert.equal(await p.evaluate(id=>window.arcMission(id),code),true)
   assert.equal((await p.innerText('.op26-brief h2')).trim(),title)
   assert.ok(await p.isVisible('#launch26'))
 }
 for(const [code,title] of [['flaps','Half flaps'],['reserve','Hydraulic loss']]){
   assert.equal(await p.evaluate(id=>window.arcMission(id),code),true)
   assert.equal((await p.innerText('.incident32-brief h2')).trim(),title)
   assert.ok(await p.isVisible('#launch26'))
   await p.tap('#cases32')
   await p.waitForSelector('#op26-'+code)
 }
 assert.equal(await p.evaluate(()=>window.arcMission('energy')),true)
 await p.waitForSelector('#flyEnergy')
 assert.match(await p.innerText('h2'),/Daily checkride/i)
 assert.equal(await p.evaluate(()=>window.arcMission('qualify')),true)
 await p.waitForSelector('#ql28')
 assert.equal(await p.locator('[data-qual28]').count(),3)
 await p.tap('[data-condition28="storm"]')
 await p.tap('[data-qual28="bolter"]')
 assert.equal(await p.getAttribute('[data-condition28="storm"]','aria-pressed'),'true')
 assert.equal(await p.getAttribute('[data-qual28="bolter"]','aria-pressed'),'true')
 console.log('Checkride, qualification and bolter touch selection passed')
 assert.equal(await p.evaluate(()=>window.arcMission('storm')),true)
 assert.match(await p.innerText('h2'),/Black squall/i)
 console.log('boot + cold go-around + warm storm briefing passed',errors)
 const native=await p.evaluate(async()=>{await navigator.share({text:'game'});navigator.vibrate(200);return note})
 console.log('mock WK bridge',native)
 assert.deepEqual(native,['text','haptic'])
 await p.tap('#startMission')
 await p.waitForSelector('#airKt:not(:empty)',{timeout:45000})
 await p.waitForTimeout(850)
 console.log('flight speed',await p.innerText('#airKt'))
 const selected=async id=>p.getAttribute(id,'aria-label')
 const startGear=await selected('#gear')
 const startFlaps=await selected('#flaps')
 await p.tap('#gear')
 await p.tap('#flaps')
 await p.waitForTimeout(200)
 assert.match(await selected('#gear'),startGear.includes('selected down')?/selected up/:/selected down/)
 assert.match(await selected('#flaps'),startFlaps.includes('selected 100%')?/selected 0%/:startFlaps.includes('selected 50%')?/selected 100%/:/selected 50%/)
 console.log('WebKit single-tap gear and flaps passed')
 await p.tap('#pause')
 await p.waitForSelector('#pauseMenu')
 await p.tap('#resume')
 await p.tap('#pause')
 await p.tap('#quit')
 await p.waitForSelector('#play')
 assert.deepEqual(errors,[])
 console.log('WebKit flight + pause + resume + quit passed')
}finally{await b.close()}

