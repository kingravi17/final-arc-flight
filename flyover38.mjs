// Local camera 9 recorder. The page can only load assets on its loopback server.
// Tools only, never shipped to players. Install Edge, Node, Python, then:
//   npm install --no-save --package-lock=false playwright-core
//   python -m pip install imageio-ffmpeg
//   node flyover38.mjs --dates=2026-12-29,2026-12-30,2026-12-31 --out=../previews
//   node web-flyover38.mjs ../previews
// Future releases must supply their server-locked rotation values as
// --salts=... in date order. Sample nine stills before recording with
// --mode=sample. On a PC without WebGL hardware use --driver=software.
// On Ubuntu, install the matching bundled Chromium. Software is automatic.
// Keep the debug JSON private. Only copy the web/ MP4 and WebP files.
import {readFileSync,existsSync,writeFileSync,renameSync} from 'node:fs'
import {gameRoot as root,parseArgs,validateStage,privateOutput,ffmpegPath,validateMission,browserPlan39,defaultOutput39,encodeThreads39} from './render39.mjs'
import {join,resolve,extname} from 'node:path'
import {createRequire} from 'node:module'
import {spawn,execFileSync} from 'node:child_process'
import {checkFrames} from './web-flyover38.mjs'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {strict as assert} from 'node:assert'

const opts=parseArgs(process.argv.slice(2))
const dates=(opts.dates||'2026-12-29').split(',')
const candidate=opts.stage&&resolve(opts.stage)
if(candidate&&dates.length!==1)throw Error('One date per staged capture required')
const staged=candidate?validateStage(candidate,dates[0],opts.draw):null
const salts=staged?[staged.draw]:opts.salts?.split(',').map(Number)
if(salts&&(salts.length!==dates.length||salts.some(x=>!Number.isInteger(x)||x<1||x>2147483647)))throw Error('One positive 31-bit server draw per date required.')
const mode=opts.mode||'capture', fps=Number(opts.fps||24), w=Number(opts.width||1280), h=w*9/16
if(!dates.every(x=>/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x))||!['capture','sample'].includes(mode)||!Number.isInteger(fps)||fps<6||fps>60||!Number.isInteger(w)||w%32||w<640||w>1728)throw Error('Expected ISO dates, 6–60 fps and a 16:9 frame between 640 and 1728 px.')
const out=privateOutput(opts.out||defaultOutput39)
const {chromium}=createRequire(import.meta.url)(opts.playwright?resolve(opts.playwright):'playwright-core')
const ffmpeg=ffmpegPath()
const localAssets=new Map()
if(staged){
  // No source from the map directory is ever evaluated or returned as a script.
  const path='scenery/'+staged.date+'/'+staged.id+'/'
  localAssets.set(path+'map.json',staged.geometry)
  localAssets.set(path+'ground.webp',staged.image)
}
async function deadline(action,ms,what){
 let timer
 try{return await Promise.race([action,new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(Error('Timeout during '+what)),ms)
 })])}finally{clearTimeout(timer)}
}
const server=createServer((req,res)=>{
 const path=req.url.split('?')[0].slice(1)
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('X-Content-Type-Options','nosniff')
 if(req.headers.host!=='127.0.0.1:'+server.address().port){res.writeHead(403);res.end();return}
 if(!path){res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas id="world"></canvas>');return}
 const file=join(root,path)
 if(req.method!=='GET'||(!localAssets.has(path)&&(!/^[\w.-]+$/.test(path)||path.startsWith('.')||!existsSync(file)))){res.writeHead(404);res.end();return}
 res.setHeader('Content-Type',({'.woff2':'font/woff2','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json'})[extname(path)]||'application/octet-stream')
 res.end(localAssets.get(path)??readFileSync(file))
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const plan=browserPlan39(opts)
let browser
try{
 browser=await chromium.launch({...plan.launch,timeout:135000})
 for(const date of dates)await deadline(render(date),plan.captureMs,'WebGL capture')
}finally{
 server.closeAllConnections()
 server.close()
 if(browser)await deadline(browser.close(),135000,'browser shutdown')
}
async function render(date){
 const start=Date.now(), errors=[]
 const p=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,timezoneId:'UTC',locale:'en-US',serviceWorkers:'block'})
 if(p.routeWebSocket)await p.routeWebSocket('**/*',socket=>socket.close())
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort())
 p.on('pageerror',e=>errors.push(e.message.slice(0,260)))
 p.on('crash',()=>errors.push('Browser process crashed'))
 p.on('response',r=>{if(!r.ok())errors.push('Bad local resource '+r.status()+' '+new URL(r.url()).pathname)})
 p.on('console',m=>{
   if(m.type()==='error'||m.type()==='warning'&&/shader error|failed to compile|context lost|canvas fallback|invalid_operation|invalid_framebuffer|fallback shader/i.test(m.text()))
     errors.push(m.text().slice(0,220))
 })
 await p.goto(origin)
 const info=await p.evaluate(async({date,salt,preset,strict,stage,scale})=>{
  const {start,daily}=await import('/flight.js')
  const {loadSite}=await import('/geography.js')
  const {draw}=await import('/render.js')
  const {flyoverLength}=await import('/flyover38.js')
  const {register38,salt38,first38}=await import('/rotation38.js')
  if(salt&&!register38([[date,salt]]))throw Error('Invalid or changed server draw')
  if(date>=first38&&!salt38(date))throw Error('Missing published date. Pass its locked draw via --salts.')
  const c=daily(date), world=document.querySelector('#world')
  if(stage){
    if(stage.airport!==c.a.id)throw Error('Staging airport mismatch')
    const {registerPacks39}=await import('/packs39.js')
    if(!registerPacks39([{...stage,date,draw:salt}]))throw Error('Invalid local map release')
  }
  c.geo=await loadSite(c.a)
  if(!c.geo)throw Error('Missing georeferenced site')
  if(stage&&(c.geo.pack39?.id!==stage.id||c.a.rwy!==stage.runway||c.geo.photo38?.naturalWidth!==1536||c.geo.photo38?.naturalHeight!==1536||
    c.geo.detail38?.id!==stage.airport||c.geo.detail38?.buildings?.length!==stage.count))
    throw Error('Staged data failed to load')
  await Promise.all([(await import('/surface15.js')).prepareTerrain(c),(await import('/sky14.js')).skyFor(c)])
  const detail=c.geo.detail38?.buildings?.length||0
  const credits=['© OpenStreetMap contributors','ESA WorldCover','Terrain Tiles']
  if(c.geo.photo38)credits.push('Contains modified Copernicus Sentinel data '+(stage?.photoYear||2026))
  if(c.geo.inset38)credits.push(c.a.id==='SFO'?'USDA NAIP':'©swisstopo')
  if(c.geo.detail38?.buildings?.some(r=>r[5]))credits.push('Microsoft Global ML Building Footprints')
  if(stage&&(!detail||!c.geo.photo38))throw Error('Missing staged survey')
  if(strict&&['SFO','ZRH','HYD'].includes(c.a.id)&&(!detail||!c.geo.photo38||(c.a.id!=='HYD'&&!c.geo.inset38)))
    throw Error('Missing imagery or detailed geometry at '+c.a.id)
  const title=await new FontFace('Arc','url(/space-grotesk.woff2)',{weight:'300 700'}).load()
  document.fonts.add(title)
  const frame=document.createElement('canvas')
  frame.width=innerWidth
  frame.height=innerHeight
  const g=frame.getContext('2d',{alpha:false})
  g.imageSmoothingQuality='high'
  function caption(t){
   g.drawImage(world,0,0,frame.width,frame.height)
   g.save()
   g.scale(frame.width/1280,frame.height/720)
   const fade=g.createLinearGradient(0,t<3.25?510:660,0,720)
   fade.addColorStop(0,'rgba(5,13,24,0)');fade.addColorStop(1,'rgba(5,13,24,.85)')
   g.fillStyle=fade;g.fillRect(0,510,1280,210)
   if(t<3.25){
     const x=50
     g.fillStyle='#86f8ec';g.font='700 17px Arc'
     g.fillText('FINAL ARC    /    '+date+'    /    SIMULATION',x,579)
     g.fillStyle='white';g.font='700 45px Arc'
     g.fillText(c.a.city+'   '+c.a.id,x,627)
     g.fillStyle='#f2f8ff';g.font='500 20px Arc'
     const wind=c.cross?Math.abs(c.cross)+' kt crosswind':c.head+' kt headwind'
     g.fillText(['Runway '+c.a.rwy,c.time,c.wet?'Wet runway':c.vis,wind].join('   ·   '),x,659)
   }
   // The decoded attribution band is inspected at 320×180. Use a bundled
   // bold face and solid backing regardless of system fonts, sky or weather.
   g.fillStyle='#05101d';g.fillRect(0,674,1280,46)
   g.fillStyle='#fff';g.font='700 20px Arc';g.fillText(credits.join(' · '),48,703,1184)
   g.restore()
  }
  const f={...start(c),x:0,z:38,h:0,v:0,roll:0,attitude:0}
  window.frame38=t=>{
   f.t=t
   draw(world,c,f,9,0,0,true,scale,preset)
   if(document.body.classList.contains('basic')||!document.querySelector('#viewport')?.dataset.path)throw Error('WebGL2 unavailable; capture aborted.')
   const context=document.querySelector('#viewport').getContext('webgl2')
   if(!context||context.isContextLost()||context.getError()!==context.NO_ERROR)throw Error('Invalid WebGL frame')
   caption(t)
   return frame.toDataURL('image/jpeg',.966).split(',')[1]
  }
  // Reuse the first frame after warmup. SwiftShader can spend seconds on it.
  window.initial38=frame38(0)
  const gl=document.querySelector('#viewport').getContext('webgl2'),debug=gl.getExtension('WEBGL_debug_renderer_info')
  return {date,draw:salt38(date),stageId:stage?.id,photoYear:c.geo.photo38?(stage?.photoYear||2026):null,
    microsoft:!!c.geo.detail38?.buildings?.some(r=>r[5]),credits,detail,airport:c.a.id,runway:c.a.rwy,city:c.a.city,time:c.time,visibility:c.vis,wet:!!c.wet,crosswind:c.cross,headwind:c.head,seed:c.seed,
    length:flyoverLength,width:frame.width,height:frame.height,sceneWidth:world.width,sceneHeight:world.height,gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'WebGL 2',path:document.querySelector('#viewport').dataset.path}
 },{date,scale:plan.sceneScale,stage:staged&&{airport:staged.airport,year:staged.year,photoYear:staged.photoYear,id:staged.id,runway:staged.runway,count:staged.count},salt:salts?.[dates.indexOf(date)],strict:mode==='capture',preset:opts.preset||plan.preset})
 assert.equal(info.width,w)
 assert.equal(info.height,h)
 if(mode==='capture')validateMission(info,staged)
 if(errors.length)throw Error(errors[0])
 console.log('READY',info.date,info.airport,'warmup',Math.round((Date.now()-start)/100)/10)
 const label=join(out,date+'-'+info.airport)
 const sample=mode==='sample'
 const times=sample?[.1,1,2.9,3.4,5,6.45,6.6,8.3,9.9]:Array.from({length:fps*info.length},(_,i)=>i/fps)
 const video=label+'.partial.mp4'
 let encoder,done
 if(!sample){
   encoder=spawn(ffmpeg,['-loglevel','error','-y','-threads','1','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-crf','16','-preset','veryfast','-threads',String(encodeThreads39),'-pix_fmt','yuv420p','-movflags','+faststart',video],{windowsHide:true,stdio:['pipe','ignore','inherit']})
   encoder.stdin.on('error',e=>errors.push('Encoder pipe failure '+e.code))
   done=once(encoder,'close')
 }
 let prior=Date.now(),previous
 try{
  for(const [i,t] of times.entries()){
   if(errors.length)throw Error(errors[0])
   const data=Buffer.from(await deadline(p.evaluate(t=>{
     if(t===0&&window.initial38){
       const initial=window.initial38
       delete window.initial38
       return initial
     }
     return window.frame38(t)
   },t),90000,'camera frame'),'base64')
   if(data.length<4096||data.equals(previous||Buffer.alloc(0)))throw Error('Blank or frozen image at '+date+' '+t)
   // Catch missing glyphs before paying for a full software render. Final
   // decoded master, web copy and poster still pass the same independent QA.
   if(i===0&&!sample&&w===1280){
     const preview=execFileSync(ffmpeg,['-v','error','-threads','1','-f','image2pipe','-vcodec','mjpeg','-i','pipe:0',
       '-vf','scale=320:180:flags=area','-pix_fmt','gray','-f','rawvideo','pipe:1'],
       {input:data,timeout:20000,windowsHide:true})
     const report=checkFrames(preview,1,fps)
     console.log('Opening frame',info.sceneWidth+'x'+info.sceneHeight,'scene, credit pixels',report.creditPixelsMin)
   }
   previous=data
   if(sample)writeFileSync(label+'-'+i+'.jpg',data)
   else if(!encoder.stdin.write(data))await deadline(once(encoder.stdin,'drain'),30000,'encoder pipe')
   const now=Date.now()
   if(sample||i%24===0)console.log(info.airport,i,now-prior,'ms/frame',Math.round(data.length/1000),'KB')
   prior=now
  }
 }finally{
  if(encoder){
   encoder.stdin.end()
   try{const [status]=await deadline(done,45000,'H.264 encoder');assert.equal(status,0)}
   finally{if(encoder.exitCode===null)encoder.kill()}
  }
 }
 assert.deepEqual(errors,[])
 if(staged&&!await p.evaluate(id=>['map.json','ground.webp'].every(asset=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/'+id+'/'+asset))),staged.id))
   throw Error('Game renderer did not use the staged map')
 if(!sample)renameSync(video,label+'.mp4')
 if(!sample)writeFileSync(label+'.json',JSON.stringify({...info,fps,preset:opts.preset||plan.preset,software:plan.software,mode:'Game simulation',source:'Final Arc · airport flyover, camera 9. See game map credits.',frames:times.length},null,2)+'\n')
 console.log('FINISHED',info.airport,(Date.now()-start)/1000)
 await p.close()
}
