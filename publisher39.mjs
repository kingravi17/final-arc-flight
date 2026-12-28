import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {parse39,parts39,message39} from './functions/shelf39.js'
import {daily,day} from './public/flight.js'
import {city38} from './public/scene38.js'
import {loadSite} from './public/geography.js'
import {validateStage,validateMission} from './render39.mjs'
export const live='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
export const sandbox='http://127.0.0.1:18149'
export const hash39=data=>createHash('sha256').update(data).digest('hex')
export const readJSON=(dir,name)=>JSON.parse(readFileSync(join(dir,name),'utf8'))
export function encode39(fields,files){
 const head=Buffer.from(JSON.stringify({...fields,sizes:files.map(f=>f.length)}))
 const len=Buffer.alloc(4)
 len.writeUInt32BE(head.length)
 const bundle=Buffer.concat([len,head,...files])
 const id=hash39(bundle)
 const {info}=parse39(bundle,id,daily(fields.date,fields.draw),fields.draw)
 return {bundle,id,info,files}
}
export async function assemble39(flight,stage,out,folder){
 const {date,draw,airport}=flight
 const s=validateStage(stage,date,String(draw))
 const meta=readJSON(stage,'stage38.json')
 const course=daily(date,draw)
 assert.equal(s.airport,airport)
 assert.equal(s.runway,course.a.rwy)
 assert(flight.qa.objective&&flight.qa.serverValidated&&flight.qa.score>0)
 const label=date+'-'+airport
 const info=readJSON(out,label+'.json')
 validateMission(info,s)
 const movie=readFileSync(join(out,'web',label+'.mp4')),poster=readFileSync(join(out,'web',label+'.webp'))
 const report=readJSON(out,label+'.qa.json')
 assert(report.status==='verified'&&report.stageId===s.id&&report.draw===draw)
 assert.equal(report.video.sha256,hash39(movie))
 assert.equal(report.poster.sha256,hash39(poster))
 // Every asset comes from the verification step. Never publish system diagnostics or a script.
 const site=await loadSite(course.a)
 const map=JSON.parse(s.geometry)
 map.source.licence='sources.json'
 const survey=city38({...site,detail38:map},()=>true,{add(){}},()=>{})
 assert(survey?.records.length>0&&survey.mesh.attributes.position.array.every(Number.isFinite)&&survey.mesh.attributes.normal.array.every(Number.isFinite),'Invalid city geometry')
 survey.mesh.dispose()
 const imagery=meta.imagery
 const sources={date,airport,draw,year:s.year,runway:s.runway,imagery,processing:meta.processing,
   credits:s.credits,footprints:readJSON(stage,'detail38.json'),
   copyright:'© OpenStreetMap contributors. Adapted geometry available under ODbL 1.0. See /credits for imagery and additional licence terms.',
   alignment:meta.alignment,notice:'Simulated scenery and weather. Some heights and surfaces are estimated.',
   geometry:'map.json',photograph:'ground.webp'}
 const data=encode39({date,airport,draw,year:s.year,count:s.count},[
   Buffer.from(JSON.stringify(map)),s.image,movie,poster,Buffer.from(JSON.stringify(sources))])
 mkdirSync(folder,{recursive:true})
 for(let k=0;k<parts39.length;k++)writeFileSync(join(folder,parts39[k]),data.files[k])
 return data
}
export async function request39(url,options={},read=r=>r.json()){
 let error
 for(let i=0;i<3;i++){
   if(i)await wait(i*3000)
   try{
    const r=await fetch(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(65000)})
    if(!r.ok)throw Error('HTTP '+r.status+' '+new URL(url).pathname)
    return await read(r)
   }catch(e){error=e}
 }
 throw error
}
export const outlook39=origin=>request39(origin+'/api/outlook')
export async function publish39(origin,data,verify=verifyFiles39){
 assert([sandbox,live].includes(origin))
 const {id,bundle,info:{date,draw}}=data
 const plan=await outlook39(origin)
 assert(plan.utc===day()&&plan.utc<date&&plan.rows.some(([d,s])=>d===date&&s===draw))
 const prior=plan.packs.find(p=>p.date===date)
 if(prior){assert.equal(prior.id,id);return verify(origin,data)}
 const signer=(await import('./identity39.mjs')).localSigner()
 async function send(op){
   const time=Date.now().toString()
   const reply=await request39(origin+'/api/publish39',{method:'POST',headers:{
    'Content-Type':'application/octet-stream','X-Arc-Operation':op,'X-Arc-Date':date,'X-Arc-Id':id,
    'X-Arc-Issued':time,'X-Arc-Signature':signer(message39(op,date,id,time))
   },body:op==='stage'?bundle:null})
   assert.equal(reply.id,id)
   assert.equal(op==='stage'?reply.ready:reply.active,true)
 }
 await send('stage')
 await verify(origin,data)
 await send('activate')
 const latest=await outlook39(origin)
 assert.deepEqual(latest.packs.find(p=>p.date===date),data.info)
}
export async function verifyFiles39(origin,{files,info}){
 const root=origin+'/scenery/'+info.date+'/'+info.id+'/'
 for(let i=0;i<parts39.length;i++){
   await request39(root+parts39[i],{},async r=>{
     assert.equal(hash39(Buffer.from(await r.arrayBuffer())),hash39(files[i]),parts39[i]+' content mismatch')
   })
 }
 await request39(root+'movie.mp4',{headers:{Range:'bytes=0-63'}},async r=>{
   assert.equal(r.status,206)
   assert.equal(r.headers.get('content-range'),'bytes 0-63/'+files[2].length)
   assert.deepEqual(Buffer.from(await r.arrayBuffer()),files[2].subarray(0,64))
 })
}
