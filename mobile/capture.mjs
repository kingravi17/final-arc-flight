// Test the exact packaged local web assets with an isolated WebView origin.
// No actual requests are sent to the live score service.
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import sharp from 'sharp'
const base='https://appassets.androidplatform.net'
const host='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
const [folder,art]=process.argv.slice(2)
fs.mkdirSync(art,{recursive:true})
const get=name=>fs.readFileSync(path.join(folder,name))
const files=JSON.parse(get('package.json')).files
for(const [n,v] of Object.entries(files))assert.equal(crypto.createHash('sha256').update(get(n)).digest('hex'),v)
const csp="frame-src 'none'; object-src 'none'; base-uri 'none'; script-src 'self' 'unsafe-inline' blob:; connect-src 'self' blob: data: "+host+" https://api.open-meteo.com"
const mime={html:'text/html',js:'application/javascript',woff2:'font/woff2',jpg:'image/jpeg',webp:'image/webp',css:'text/css',json:'application/json',png:'image/png',txt:'text/plain',wav:'audio/wav',mp3:'audio/mpeg'}
const b=await chromium.launch({args:['--enable-gpu','--enable-unsafe-swiftshader']})
const log={hashes:Object.keys(files).length,issues:[],unexpected:[],views:[],screenshots:[],rejectedOffline:0,bridge:[]}
const operations={wave:'Runway closed',drop:'Lifeline',turn:'Monsoon turn',scan:'Valley survey',glide:'Silent final'}
async function missionLinks(p){
  await p.tap('#arrive')
  const viewport=p.viewportSize()
  for (const [width,height] of [[320,568],[568,320]]) {
    await p.setViewportSize({width,height})
    for (const index of [0,1,2]) {
      await p.selectOption('#craft',{index})
      const card=await p.locator('#aircraft32 .fleet32').evaluate(el=>{
        const tip=el.querySelector('p'), select=document.querySelector('#craft')
        const ctx=document.createElement('canvas').getContext('2d')
        const style=getComputedStyle(select)
        ctx.font=style.fontSize+' '+style.fontFamily
        const space=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-16
        return {fits:ctx.measureText(select.selectedOptions[0].textContent).width<=space,
          span:tip.clientWidth/el.clientWidth,ref:el.children[1].textContent}
      })
      assert.ok(card.span>.8 && card.fits, JSON.stringify({width,index,card}))
      assert.ok(card.ref.includes(String([140,128,152][index])))
    }
  }
  await p.setViewportSize(viewport)
  log.coldLinks=[]
  log.warmLinks=[]
  const routes={...operations,carrier:'Catch the wire',crosswind:'Crosswind watch',storm:'Black squall',
                emergency:'Emergency flights',gear:'Gear jam',engine:'Engine out',brakes:'Anti-skid loss',
                flaps:'Half flaps',reserve:'Hydraulic loss',reject:'Touch and go',tower:'Late clearance',energy:'Daily checkride',qualify:'Carrier flights'}
  for(const [code,title] of Object.entries(routes)){
    await p.goto(base+'/?link='+code+'#'+code,{waitUntil:'domcontentloaded'})
    await p.waitForSelector('h2')
    assert.equal((await p.innerText('h2')).trim(),title)
    if(code==='qualify'){
      assert.equal(await p.locator('[data-condition28]').count(),3)
      assert.equal(await p.locator('[data-qual28]').count(),3)
    } else if(code==='energy')await p.waitForSelector('#flyEnergy')
    log.coldLinks.push(code)
  }
  for(const [code,title] of Object.entries(routes)){
    assert.equal(await p.evaluate(id=>window.arcMission(id),code),true)
    assert.equal((await p.innerText('h2')).trim(),title)
    log.warmLinks.push(code)
  }
  for(const value of ['https://invalid.example','../../','drop?pilot=1','storm#x','flaps?score=1000','reserve#gear','reserve/extra','tower/extra','reject?points=1','unexpected',''])
    assert.equal(await p.evaluate(id=>window.arcMission(id),value),false)
  console.log('Cold and warm mission links passed, including invalid target rejection')
}
async function launch(width,height,deviceScaleFactor){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(45000)
 p.on('pageerror',e=>log.issues.push(e.message))
 p.on('console',e=>{if(/Content Security Policy|WebGL: INVALID|Shader Error/i.test(e.text()))log.issues.push(e.text().slice(0,180))})
 await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url()),n=u.pathname.slice(1)||'index.html'
   if(u.origin===base && Object.hasOwn(files,n)){
     return r.fulfill({body:get(n),headers:{'content-type':mime[n.split('.').pop()]||'application/octet-stream','content-security-policy':csp,'x-content-type-options':'nosniff'}})
   }
   if (u.origin===host && n.startsWith('api') && req.method()==='GET')log.rejectedOffline++
   else if(n!=='favicon.ico')log.unexpected.push([req.method(),u.pathname])
   return r.abort('internetdisconnected')
 })
 await p.addInitScript(()=>{
   window.localReports=[]
   window.FinalArcHost={post:s=>localReports.push(JSON.parse(s).type)}
   Object.defineProperty(navigator,'onLine',{get:()=>false})
 })
 return p
}
async function capture(p,filename){
 const bytes=await p.screenshot({path:path.join(art,filename+'.png'),scale:'device'})
 log.screenshots.push([filename,bytes.readUInt32BE(16),bytes.readUInt32BE(20)])
}
async function trial(name,width,height,dpr,mission,view){
 const p=await launch(width,height,dpr)
 try{
   await p.goto(base+'/',{waitUntil:'domcontentloaded'})
   await p.waitForSelector('#play')
   log.version=await p.innerText('.brand')
   assert.ok(await p.isHidden('#install'))
   assert.equal(await p.locator('a[href="refresh.html"]').count(),0)
   if(name==='Android'){
     for(const page of ['privacy.html','support.html','credits.html']){
       if(!Object.hasOwn(files,page))throw Error('Missing '+page)
       await p.goto(base+'/'+page)
       await p.waitForSelector('main')
     }
     await p.goto(base+'/')
     log.bridge=await p.evaluate(async()=>{
        navigator.vibrate(62)
        await navigator.share({text:'Test only'})
        const a=document.createElement('a')
        a.download='score.png'
        a.href=document.createElement('canvas').toDataURL()
        a.click()
        a.download='flight.json'
        a.href=URL.createObjectURL(new Blob(['[]'],{type:'application/json'}))
        a.click()
        await new Promise(resolve=>setTimeout(resolve,300))
        return localReports
     })
     assert.deepEqual(log.bridge,['haptic','text','card','log'])
   }
   if(mission==='daily'){
     await p.tap(view==='Cockpit'?'#deckPlay':'#play')
   } else if(Object.hasOwn(operations,mission)){
     await p.tap('#op26-'+mission)
     await p.waitForSelector('#launch26')
     assert.equal((await p.innerText('.op26-brief h2')).trim(),operations[mission])
     if(view==='Cockpit')await p.selectOption('#op26View',{index:1})
     await p.waitForTimeout(400)
     await capture(p,name+'-brief')
     await p.tap('#launch26')
   } else {
     await p.tap('#'+(mission==='carrier'?'carrier23':mission+'24'))
     if(view==='Cockpit')await p.selectOption('#seat',{index:1})
     await p.waitForTimeout(400)
     await capture(p,name+'-brief')
     if(name==='Android'){
       await p.setViewportSize({width:568,height:320})
       await p.tap('#practice25')
       await p.waitForSelector('#school25[open]')
       await p.waitForTimeout(250)
       log.shallowButtons=await p.locator('#school25 button[data-lesson]').evaluateAll(buttons=>buttons.map(b=>{
         const rect=b.getBoundingClientRect()
         return {lesson:b.dataset.lesson,height:rect.height,reachable:b.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))}
       }))
       await p.tap('#school25 header button')
       await p.setViewportSize({width,height})
       assert.ok(log.shallowButtons.length>0)
       console.log('Shallow phone',log.shallowButtons)
     }
     await p.tap('#startMission')
   }
   await p.waitForSelector('#airKt:not(:empty)')
   assert.ok(!await p.locator('body.basic').count())
   await p.waitForTimeout(1500)
   await capture(p,name+'-flight')
   log.views.push({mission,view,width,height,airspeed:await p.innerText('#airKt')})
   if(name==='Android'){
     await p.setViewportSize({width:480,height:280})
     await p.waitForTimeout(400)
     log.chase480=await p.evaluate(()=>{
       const bounds=selector=>{
         const element=document.querySelector(selector)
         const {left,top,width,height}=element.getBoundingClientRect()
         return {left,top,width,height,reachable:element.contains(document.elementFromPoint(left+width/2,top+height/2))}
       }
       return {band:bounds('#hud .air-band'),hook:bounds('#hook23'),camera:bounds('#camera'),stick:bounds('#stick')}
     })
     console.log('480 x 280 chase',log.chase480)
     await p.setViewportSize({width,height})
   }
   if(mission==='drop'){
     p.once('dialog',async dialog=>dialog.accept())
     assert.equal(await p.evaluate(()=>window.arcMission('storm')),false)
     assert.ok(await p.isVisible('#game'))
   }
   await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
   await p.waitForSelector('#pauseMenu')
   await p.tap('#resume')
   await p.waitForSelector('#pauseMenu',{state:'hidden'})
   await p.tap('#pause')
   await p.tap('#quit')
   await p.waitForSelector('#play')
   console.log(name,'flight, pause, resume, quit passed',log.issues)
   if(name==='Android'){
     await feature(p)
     await missionLinks(p)
   }
 } finally {await p.close()}
}
async function feature(p){
 const result=await p.evaluate(async()=>{
   const T=await import('/three.js')
   const {skyFor}=await import('/sky14.js')
   const {makeCarrierView}=await import('/carrierView.js')
   const {carrierStart}=await import('/carrier.js')
   const {missions,dispatch}=await import('/missions.js')
   const c=dispatch(missions.find(m=>m.options.operation==='crosswind'),3,false)
   const engine=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
   engine.setSize(1024,500)
   await skyFor(c)
   const v=makeCarrierView(engine,c),f=carrierStart(c)
   Object.assign(f,{x:7,t:56,z:-73,attitude:5,h:16,roll:8,heading:-3,power:80})
   await new Promise(ok=>setTimeout(ok,720))
   v.draw(f,0,-.32,.07,1024,500)
   const canvas=document.createElement('canvas')
   canvas.width=1024;canvas.height=500
   const ctx=canvas.getContext('2d')
   ctx.drawImage(engine.domElement,0,0)
   const grad=ctx.createLinearGradient(0,0,500,0)
   grad.addColorStop(0,'rgba(5,18,32,.91)');grad.addColorStop(.67,'rgba(8,23,40,.52)');grad.addColorStop(1,'rgba(5,18,32,0)')
   ctx.fillStyle=grad;ctx.fillRect(0,0,500,500)
   const font=new FontFace('ArcLogo','url(/display.woff2)')
   await font.load();document.fonts.add(font)
   ctx.fillStyle='#ffab61';ctx.fillRect(78,183,48,5)
   ctx.fillStyle='#ffffff';ctx.font='86px ArcLogo';ctx.fillText('FINAL ARC',74,274,330)
   ctx.fillStyle='#a8f8e8';ctx.font='bold 19px sans-serif';ctx.fillText('DAILY FLIGHT CHALLENGES',78,315,324)
   v.dispose();engine.dispose()
   return canvas.toDataURL('image/png').split(',')[1]
 })
 await sharp(Buffer.from(result,'base64')).removeAlpha().png().toFile(path.join(art,'Play-feature.png'))
}
try{
 await trial('Android',640,360,3,'crosswind','Chase')
 await trial('Android-rescue',640,360,3,'drop','Chase')
 await trial('Android-night',640,360,3,'daily','Cockpit')
 await trial('iPhone',956,440,3,'storm','Cockpit')
 await trial('iPhone-day',956,440,3,'carrier','Chase')
 await trial('iPad',1376,1032,2,'crosswind','Chase')
 await trial('iPad-night',1376,1032,2,'daily','Cockpit')
 assert.deepEqual(log.issues,[])
 assert.deepEqual(log.unexpected,[])
}finally{
 fs.writeFileSync(path.join(art,'packaged-checks.json'),JSON.stringify(log,null,2))
 await b.close()
}
