// Free hosted runner entry point. Only the final job may request GitHub OIDC.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync,appendFileSync,copyFileSync} from 'node:fs'
import {assemble39,hash39,readJSON,request39,outlook39,live,verifyFiles39} from './publisher39.mjs'
import {parse39} from './functions/shelf39.js'
import {validateStage,readLocal,privateOutput} from './render39.mjs'
import {day,daily} from './public/flight.js'
import {register38,salt38,iso38} from './public/rotation38.js'
import {validInfo39} from './public/packs39.js'
import {inspect37} from './dispatch37.mjs'

export function schedule(plan,utc=day()){
 assert.equal(plan.utc,utc,'Stale UTC day')
 assert(register38(plan.rows)&&Array.isArray(plan.cloudDates)&&Array.isArray(plan.packs),'Unrecognized service')
 for(const p of plan.packs){
   assert(validInfo39(p)&&plan.rows.some(([d,s])=>d===p.date&&s===p.draw)&&daily(p.date,p.draw).a.id===p.airport)
 }
 assert(plan.cloudDates.every(date=>plan.packs.some(p=>p.date===date)))
 const flights=[1,2,3].map(offset=>{
   const date=iso38(utc,offset)
   assert(plan.rows.some(([d])=>d===date),'Unconfirmed draw')
   const draw=salt38(date),a=daily(date,draw).a
   return {date,draw,airport:a.id,runway:a.rwy}
 })
 return {utc,flights,action:'prepare',status:'ready for UTC rotation'}
}
export function pending(plan,utc=day()){
 const {flights}=schedule(plan,utc)
 const covered=f=>plan.packs.some(p=>p.date===f.date)
 // Missing days before upgrades. The last scheduled run is a retry window.
 return flights.filter(f=>!plan.cloudDates.includes(f.date)).sort((a,b)=>Number(covered(a))-Number(covered(b)))
}
async function engineCheck(){
 for(const name of ['app.js','render.js','flight.js','geography.js','landscape.js','survey38.js','scene38.js','skyline.js','alerts.js','corridor41.js','weather.js','enroute.js','facades41.js','impact41.js','wind41.js','collision41.js','fleet.js','environment.js','airframe.js','hudson42.js','hudsonJet42.js','hudsonBoats42.js','material42.js','shadows42.js','water42.js','clouds42.js','light16.js','performance15.js','lens16.js','controls.js','optics16.js','carrierView.js','flyover38.js','rotation38.js','packs39.js','outlook38.js','sw.js']){
   const digest=hash39(readFileSync(join('public',name)))
   assert.equal(await request39(live+'/'+name,{},async r=>hash39(Buffer.from(await r.arrayBuffer()))),digest,'Live engine mismatch '+name)
 }
}
function step(program,args,timeout){
 const r=spawnSync(program,args,{timeout,windowsHide:true,encoding:'utf8',maxBuffer:4194304})
 if(r.error)throw r.error
 if(r.status!==0)throw Error(args[0]+' failed: '+(r.stderr||r.stdout).slice(-1900))
 return r.stdout.trim()
}
export function enhance(f,stage,bake,destination){
 const {date,draw,airport,runway}=f
 const source=validateStage(stage,date,String(draw))
 const meta=readJSON(stage,'stage38.json'),img=meta.imagery
 const record=JSON.parse(readLocal(join(bake,'gpu40.json'),131072))
 assert.equal(record.version,40)
 assert.equal(record.stageSha256,source.id)
 assert.equal(record.sourceSha256,img.sha256)
 assert.deepEqual([record.date,record.draw,record.airport,record.runway],[date,draw,airport,runway])
 assert.equal(record.metrics.buildings,source.count)
 assert(record.preview.wallPixels>0&&record.preview.roofPixels>0&&record.metrics.rgbMeanAbsoluteError<10&&record.metrics.rgbRmse<20)
 assert(record.gpu===true?record.device==='cuda:0'&&record.peakCudaBytes>0&&record.brokerSha256:record.gpu===false&&record.device==='cpu')
 const ground=readLocal(join(bake,'ground.webp'),2000000)
 assert.equal(record.files['ground.webp'],hash39(ground))
 assert.equal(record.files['preview.webp'],hash39(readLocal(join(bake,'preview.webp'),3000000)))
 privateOutput(destination)
 assert.notEqual(resolve(destination),resolve(stage))
 for(const name of Object.keys(meta.files)){
   if(name===img.asset)writeFileSync(join(destination,name),ground)
   else copyFileSync(join(stage,name),join(destination,name))
 }
 meta.processing={renderer:record.gpu?'kaggle-cuda':'cpu',version:40,accelerator:record.gpu?'NVIDIA Tesla T4':undefined,stage:source.id,originalSha256:img.sha256,
  buildings:source.count,taggedHeights:record.metrics.heightTags,
  description:'Satellite albedo with map-derived 3D contact shading. Heights without measurements are estimated.'}
 meta.files[img.asset]=img.sha256=hash39(ground)
 writeFileSync(join(destination,'stage38.json'),JSON.stringify(meta))
 const result=validateStage(destination,date,String(draw))
 assert.equal(result.count,source.count)
 return meta.processing
}
export async function renderFlight(f,base,stage,playwright){
 const {date,draw,airport}=f
 const flight={...await inspect37(date),draw}
 assert.equal(flight.airport,airport)
 const out=join(base,'films'),pack=join(base,'pack')
 const args=['--date='+date,'--draw='+draw,'--playwright='+playwright]
 console.log('Rendering and decoding '+airport+' '+date)
 step(process.execPath,['render39.mjs',...args,'--stage='+stage,'--out='+out],2700000)
 const data=await assemble39(flight,stage,out,pack)
 console.log('Verifying portrait gameplay, runway, controls and geometry')
 const proof=step(process.execPath,['smoke39.mjs',...args,'--airport='+airport,'--pack='+pack,
   '--id='+data.id,'--year='+data.info.year,'--count='+data.info.count,'--out='+base,'--timeout=240000'],480000)
 assert(proof.includes('"ok":true'),'No gameplay confirmation')
 writeFileSync(join(base,'gameplay.json'),proof)
 writeFileSync(join(base,'release.bin'),data.bundle)
 console.log(JSON.stringify({id:data.id,airport,draw,date,buildings:data.info.count,score:flight.qa.score,gameplay:true}))
 return data
}
async function credential(op,date,id){
 const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
 assert(url.protocol==='https:'&&url.hostname.endsWith('.actions.githubusercontent.com'))
 url.searchParams.set('audience',live+'/publish/'+op+'/'+date+'/'+id)
 const r=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(30000)})
 if(!r.ok)throw Error('GitHub identity request failed')
 const {value}=await r.json()
 assert(typeof value==='string'&&/^[\w.-]+$/.test(value)&&value.length<16384)
 console.log('::add-mask::'+value)
 return value
}
export async function publishCloud(f,bundle,identity=credential){
 const {date,draw}=f,id=hash39(bundle)
 const {data:files,info}=parse39(bundle,id,daily(date,draw),draw)
 const plan=await outlook39(live)
 assert.deepEqual(schedule(plan).flights.find(p=>p.date===date),f)
 if(plan.cloudDates.includes(date)){
   assert.deepEqual(plan.packs.find(p=>p.date===date),info)
   return verifyFiles39(live,{files,info})
 }
 async function send(op){
   const token=await identity(op,date,id)
   const reply=await request39(live+'/api/publish39',{method:'POST',headers:{
    'Content-Type':'application/octet-stream','X-Arc-Operation':op,'X-Arc-Date':date,'X-Arc-Id':id,
    Authorization:'Bearer '+token
   },body:op==='stage'?bundle:null})
   assert.equal(reply.id,id)
   assert.equal(op==='stage'?reply.ready:reply.active,true)
 }
 await send('stage')
 await verifyFiles39(live,{files,info})
 await send('activate')
 const latest=await outlook39(live)
 assert(latest.cloudDates.includes(date))
 assert.deepEqual(latest.packs.find(p=>p.date===date),info)
 if(identity===credential)console.log('Verified live pack '+date+' '+info.airport+' '+id)
}

if(import.meta.main){
 const [command,date]=process.argv.slice(2)
 const plan=await outlook39(live)
 const report=schedule(plan)
 if(command==='plan'){
   const requested=process.env.REQUESTED_DAY
   const next=pending(plan).find(f=>!requested||f.date===requested)
   assert(!requested||next||plan.cloudDates.includes(requested),'Requested date must be in the pending three-day outlook')
   console.log(next?'Next '+next.date+' '+next.airport:requested?'Requested date already verified.':'All three days already verified.')
   if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,'date='+(next?.date||'')+'\n')
 }else{
   const f=report.flights.find(x=>x.date===date)
   assert(f,'Requested date is no longer in the next three days')
   const temp=process.env.RUNNER_TEMP
   assert(temp)
   const base=privateOutput(join(temp,'mission')),stage=join(base,'stage',date)
   if(command==='prepare'){
     await engineCheck()
     writeFileSync(join(base,'next-three.json'),JSON.stringify(report))
     await inspect37(date)
     console.log(step('python',['-B','stage38.py',date,'--base-dir='+base],1500000))
     const scene=validateStage(stage,date,String(f.draw))
     console.log(f.airport+' geometry verified, '+scene.count+' footprints')
   }else if(command==='render'){
     const dir=join(base,'derived')
     const bake=process.argv[4]
     assert(['cpu','kaggle'].includes(bake))
     const {renderer}=enhance(f,stage,join(base,bake),dir)
     assert.equal(renderer,bake==='kaggle'?'kaggle-cuda':'cpu')
     console.log('Verified '+renderer+' flight texture and 3D preview')
     await renderFlight(f,base,dir,join(temp,'browser','node_modules','playwright-core'))
   }else if(command==='probe'){
     // The all-zero digest and empty request cannot create a release.
     const id='0'.repeat(64),token=await credential('stage',date,id)
     const [h,c]=token.split('.').slice(0,2).map(s=>JSON.parse(Buffer.from(s,'base64url')))
     const url=live+'/api/publish39',wf='kingravi17/final-arc-flight/.github/workflows/daily.yml@refs/heads/main'
     const req=new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token,
       'X-Arc-Id':id,'X-Arc-Date':date,'X-Arc-Operation':'stage','Content-Type':'application/octet-stream'}})
     const {github39}=await import('./functions/github40.js')
     const ok=!!await github39(req)
     console.log('Identity checks',JSON.stringify({ok,typ:h.typ==='JWT',rsa:h.alg==='RS256',
       kid:/^[a-zA-Z0-9_-]+$/.test(h.kid),wf:c.workflow_ref===wf,job:!c.job_workflow_ref||c.job_workflow_ref===wf,
       owner:c.repository_owner_id==='14358622',repo:c.repository_id==='1513329051',
       aud:c.aud===live+'/publish/stage/'+date+'/'+id,sub:c.sub==='repo:kingravi17/final-arc-flight:ref:refs/heads/main',
       immutable:c.sub==='repo:kingravi17@14358622/final-arc-flight@1513329051:ref:refs/heads/main',
       branch:c.ref_type==='branch',github:c.runner_environment==='github-hosted',jti:!!c.jti,
       noEnvironment:!c.environment,ttl:c.exp-c.iat,nbf:c.nbf-c.iat}))
     const res=await fetch(req,{redirect:'error'})
     console.log('Empty body status',res.status)
     assert(ok&&res.status===413,'Release identity rejected')
   }else if(command==='publish'){
     await engineCheck()
     const release=readLocal(join(base,'release.bin'),16000000)
     assert.equal(hash39(release),process.env.BUNDLE_SHA256,'Artifact digest mismatch')
     await publishCloud(f,release)
   }else throw Error('Unknown stage')
 }
}
