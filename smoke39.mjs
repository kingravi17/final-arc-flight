// Local portrait smoke check against an isolated, read-only site and UTC draw.
// node smoke39.mjs --date=2026-12-29 --draw=1267313832 --airport=HYD --out=./evidence
// Optional --playwright=/path/to/playwright-core --browser=chromium --driver=software
// Defaults to bundled Chromium + SwiftShader on Linux, installed Edge on Windows.
// Staging: --pack=/absolute/folder --id=<64 hex> --year=2026 --count=4000
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFileSync, lstatSync} from 'node:fs'
import {extname, join, resolve, isAbsolute} from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {once} from 'node:events'
import {parseArgs} from 'node:util'
import {daily, goals} from './public/flight.js'
import {validInfo39} from './public/packs39.js'
import {register38} from './public/rotation38.js'
import {browserPlan39,readLocal,privateOutput} from './render39.mjs'

const names=['date','draw','airport','playwright','browser','driver','out','pack','id','year','count','timeout']
const {values:o}=parseArgs({options:Object.fromEntries(names.map(k=>[k,{type:'string'}]))})
const {date,airport,pack,id}=o, draw=Number(o.draw), year=Number(o.year), count=Number(o.count)
const plan=browserPlan39(o)
const timeout=Number(o.timeout||plan.smokeMs)
assert.ok(Number.isInteger(timeout)&&timeout>=10000&&timeout<=240000,'--timeout must be 10000–240000 ms')
assert.ok(/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date),'Expected --date=YYYY-MM-DD')
assert.ok(Number.isInteger(draw)&&draw>0&&draw<=0x7fffffff,'Expected --draw=positive-integer')
assert.ok(/^[A-Z]{3}$/.test(airport),'Expected --airport=IATA')
assert.ok(register38([[date,draw]]),'Invalid or conflicting UTC draw')
const expected=daily(date,draw)
assert.equal(expected.a.id,airport,'Requested draw does not yield the specified airport')
const packs=[],files=new Map()
if(pack!==undefined){
  const metadata={date,airport,id,draw,year,count}
  assert.ok(isAbsolute(pack)&&validInfo39(metadata),'Invalid --pack path, --id, --year or --count')
  assert.ok(lstatSync(pack).isDirectory(),'Pack must be a directory')
  for(const name of ['map.json','ground.webp']){
    const path=join(pack,name)
    // Snapshot only our data-only map and WebP image. Do not serve scripts
    // from a staging folder or re-read a changed asset during the test.
    const bytes=readLocal(path,name==='map.json'?4_194_304:8_388_608)
    if(name==='map.json'){
      const map=JSON.parse(bytes)
      assert.ok(map.id===airport&&map.buildings?.length===count&&
        map.source?.alignment?.runway===expected.a.rwy,'Map does not match the flight')
    }else assert.ok(bytes.toString('ascii',0,4)==='RIFF'&&bytes.readUInt32LE(4)+8===bytes.length&&
       bytes.toString('ascii',8,12)==='WEBP','Incorrect imagery format')
    files.set('/scenery/'+date+'/'+id+'/'+name,bytes)
  }
  packs.push(metadata)
}else assert.ok([o.id,o.count,o.year].every(v=>v===undefined),'Missing --pack for staged map')
const {chromium}=createRequire(import.meta.url)(o.playwright?resolve(o.playwright):'playwright-core')
const root=fileURLToPath(new URL('./public/',import.meta.url))
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg'}
const hits=new Set()
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0]
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403).end();return}
  if(req.method!=='GET'){res.writeHead(405).end();return}
  if(url.startsWith('/api/')){
    hits.add(url)
    const data=url==='/api/outlook'?{utc:date,rows:[[date,draw]],packs}:{boards:[],top:[],stats:{},pilots:0}
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data))
    return
  }
  const name=url==='/'?'index.html':url.slice(1)
  const path=/^[\w-][\w.-]*$/.test(name)&&join(root,name)
  if(files.has(url)||path)try{
    const bytes=files.get(url)??readFileSync(path)
    hits.add(url)
    res.writeHead(200,{'Content-Type':types[extname(name)]||'application/octet-stream'}).end(bytes)
    return
  }catch{}
  res.writeHead(404).end()
})

const label=date+'-'+airport
const evidence={}
if(o.out)privateOutput(o.out)
let browser,page,stage='browser startup'
const errors=[]
async function check(){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  browser=await chromium.launch({...plan.launch,timeout:Math.min(timeout,90000)})
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,locale:'en-US',timezoneId:'UTC',serviceWorkers:'block'})
  await context.route('**/*',route=>{
    const r=route.request()
    return new URL(r.url()).origin===origin&&r.method()==='GET'?route.continue():route.abort()
  })
  if(context.routeWebSocket)await context.routeWebSocket('**/*',ws=>ws.close())
  page=await context.newPage()
  page.setDefaultTimeout(Math.min(timeout,plan.software?80000:40000))
  page.on('crash',()=>errors.push('Browser process crashed'))
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{
    if(/shader error|program (?:not valid|failed)|invalid_(?:operation|value|enum)|VALIDATE_STATUS|WebGL.*(?:error|context lost)|fragment shader is not compiled/i.test(m.text()))errors.push(m.text().slice(0,320))
  })
  await page.addInitScript(date=>{
    const now=Date.now,offset=Date.parse(date+'T10:00:00Z')-now()
    Date.now=()=>now()+offset
    localStorage.setItem('arc-audio','off')
    // Keep actual rendering and asset loaders intact. Count real draw calls on
    // each context, and observe which loaded photo was composited onto a map.
    const calls=new WeakMap(), painted=new WeakSet()
    window.smoke39={calls,painted}
    for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const proto=WebGL2RenderingContext.prototype, draw=proto[key]
      proto[key]=function(...args){
        const result=draw.apply(this,args)
        calls.set(this.canvas,(calls.get(this.canvas)||0)+1)
        return result
      }
    }
    const proto=CanvasRenderingContext2D.prototype, blit=proto.drawImage
    proto.drawImage=function(source,...args){
      const result=blit.call(this,source,...args)
      if(source instanceof HTMLImageElement)painted.add(source)
      return result
    }
  },date)
  stage='daily draw'
  await page.goto(origin,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#map37')
  assert.ok(hits.has('/api/outlook'),'Flight desk bypassed the mock UTC service')
  assert.match(await page.locator('.station').first().innerText(),new RegExp('^'+airport+'\\s*/\\s*RWY '+expected.a.rwy+'\\b'))
  assert.match(await page.locator('#play').innerText(),/fly challenge/i)
  stage='3D briefing'
  await page.tap('#map37')
  await page.waitForFunction(()=>/km|unavailable|2D map/.test(document.querySelector('#brief37 output')?.textContent||''))
  assert.match(await page.locator('#brief37 output').innerText(),/km/,'Missing WebGL map')
  assert.ok((await page.locator('#brief37 .eyebrow37').innerText()).includes(date))
  assert.ok((await page.locator('#brief37 h2').innerText()).includes(airport))
  assert.equal(await page.locator('#brief37 .plan37 strong').textContent(),goals[expected.objective])
  assert.deepEqual(await page.locator('#brief37 .stats37 span').allTextContents(),[
    [expected.time,expected.vis,expected.wet?'Wet':'Dry'].join(' · '),
    Math.abs(expected.cross)+' kt '+(expected.cross<0?'←':'→')+' crosswind',
    expected.head+' kt headwind'
  ])
  const report=await page.evaluate(async()=>{
    const {day,daily}=await import('/flight.js'),{salt38}=await import('/rotation38.js')
    const {loadSite}=await import('/geography.js')
    const c=daily(),m=await loadSite(c.a)
    const rows=m.detail38?.buildings||[]
    return {date:day(),draw:salt38(day()),airport:c.a.id,seed:c.seed,pack:m.pack39?.id,
      photo:m.photo38?.naturalWidth,painted:smoke39.painted.has(m.photo38),
      outlines:rows.length,geometry:rows.filter(r=>r[0]>0&&r[2]?.length>=6).length}
  })
  assert.equal(report.date,date)
  assert.equal(report.draw,draw)
  assert.equal(report.seed,expected.seed)
  assert.equal(report.airport,airport)
  if(pack){
    assert.equal(report.pack,id,'Pack failed to install or fallback map was used')
    assert.equal(report.outlines,count)
    for(const url of files.keys())assert.ok(hits.has(url),'Missing local fetch for '+url)
  }
  assert.ok(report.photo>0&&report.painted&&report.geometry>0,'No aerial imagery or building geometry: '+JSON.stringify(report))
  assert.match(await page.locator('#source37').textContent(),/^[1-9]\d* building outlines/)
  await page.tap('[data-map="apron"]')
  await page.waitForFunction(()=>/2\.[01] km/.test(document.querySelector('#brief37 output')?.textContent))
  evidence.map=await sample('#brief37 canvas','map')
  stage='touch launch'
  const before=await page.evaluate(()=>smoke39.calls.get(document.querySelector('#viewport'))||0)
  await page.tap('#launchMap37')
  await page.waitForSelector('#gear[aria-label*="selected up"]:visible')
  await page.waitForFunction(n=>{
    const gl=document.querySelector('#viewport')
    return gl?.dataset.path&&(smoke39.calls.get(gl)||0)>n
  },before)
  assert.equal(await page.locator('#gear b').innerText(),'UP')
  stage='gear deployment'
  await page.tap('#gear')
  await page.waitForFunction(()=>/Landing gear [1-9]\d*%, selected down/.test(document.querySelector('#gear')?.getAttribute('aria-label')))
  const gear=await page.locator('#gear').getAttribute('aria-label')
  const controls=await page.evaluate(()=>{
    const problems=[]
    if(document.documentElement.scrollWidth>innerWidth+1)problems.push('horizontal overflow')
    for(const id of ['gear','flaps','power','stick','pause']){
      const el=document.getElementById(id),r=el?.getBoundingClientRect()
      if(!r||r.width<24||r.height<24||r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||
        !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))problems.push(id)
    }
    return problems
  })
  assert.deepEqual(controls,[],'Mobile controls outside viewport or obstructed: '+controls.join(', '))
  evidence.flight=await sample('#viewport','flight')
  assert.ok(evidence.flight.calls>before)
  assert.deepEqual(errors,[])
  return {ok:true,...report,gear,viewport:'390x844',evidence}
}

async function sample(selector,name){
  const el=page.locator(selector)
  await el.waitFor({state:'visible'})
  const stats=await el.evaluate(canvas=>{
    const gl=canvas.getContext('webgl2')
    return {calls:smoke39.calls.get(canvas)||0,width:canvas.width,height:canvas.height,
      active:!!gl&&!gl.isContextLost(),path:canvas.dataset.path}
  })
  assert.ok(stats.active&&stats.calls>1&&stats.width>100&&stats.height>100,'No live '+name+' geometry')
  // The composited screenshot also works with preserveDrawingBuffer=false.
  const screenshotMs=plan.software?40000:12000
  const image=await el.screenshot({timeout:screenshotMs})
  const levels=await page.evaluate(async(data)=>{
    const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(data),v=>v.charCodeAt(0))],{type:'image/png'}))
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=48;canvas.height=48
    ctx.drawImage(bitmap,0,0,48,48);bitmap.close()
    const pixels=ctx.getImageData(0,0,48,48).data,values=new Set()
    for(let i=0;i<pixels.length;i+=4)values.add((pixels[i]+2*pixels[i+1]+pixels[i+2])>>2)
    return values.size
  },image.toString('base64'))
  assert.ok(levels>=12,'Blank or flat '+name+' screenshot')
  const path=o.out&&join(o.out,label+'-'+name+'.png')
  if(path)await page.screenshot({path,timeout:screenshotMs})
  return {...stats,levels,pathToScreenshot:path}
}

let timer
try{
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Smoke check timed out')),timeout)})
  const result=await Promise.race([check(),deadline])
  console.log(JSON.stringify(result))
}catch(err){
  process.exitCode=1
  console.error(JSON.stringify({ok:false,stage,message:err.message.slice(0,600),errors,evidence}))
}finally{
  clearTimeout(timer)
  server.close()
  server.closeAllConnections()
  const stop=setTimeout(()=>process.exit(process.exitCode??0),25000)
  try{
    await page?.context().close().catch(()=>{})
    await browser?.close()
  }finally{stop.unref()}
}
