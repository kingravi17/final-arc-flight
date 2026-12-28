// Separate from all scores, pilot data and gameplay. Only signed, fixed-format
// data bundles can be staged. Reading a bundle never imports executable code.
import {github39} from './github40.js'
import {day,daily} from '../public/flight.js'
import {iso38} from '../public/rotation38.js'
import {validInfo39} from '../public/packs39.js'
export const parts39=['map.json','ground.webp','movie.mp4','poster.webp','sources.json']
const mime=['application/json','image/webp','video/mp4','image/webp','application/json']
const limit=[3000000,2400000,5500000,250000,180000]
const max=11000000
const txt=new TextDecoder('utf-8',{fatal:true})
export const message39=(op,date,id,time)=>['FinalArc-39',op,date,id,time].join('\n')
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('')
const digest=async b=>hex(await crypto.subtle.digest('SHA-256',b))
const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
const answer=data=>Response.json(data,{headers:{'Cache-Control':'no-store'}})
const b64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
export async function authorize39(request,pub){
 const {headers}=request
 const op=headers.get('x-arc-operation'),date=headers.get('x-arc-date'),id=headers.get('x-arc-id'),time=headers.get('x-arc-issued')
 if(!['stage','activate'].includes(op)||!/^20\d\d-\d\d-\d\d$/.test(date)||!/^[a-f0-9]{64}$/.test(id)||
   !/^\d{13}$/.test(time)||Math.abs(Date.now()-Number(time))>300000)return null
 try{
  const key=await crypto.subtle.importKey('raw',b64(pub),'Ed25519',false,['verify'])
  if(await crypto.subtle.verify('Ed25519',key,b64(headers.get('x-arc-signature')),new TextEncoder().encode(message39(op,date,id,time))))return {op,date,id}
 }catch{}
 return null
}
function check(x){if(!x)throw Error('Invalid bundle')}
export function parse39(bytes,id,course,draw){
 const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0)
 check(n>0&&n<1024&&bytes.length<=max)
 const {date,airport,year,count,sizes,draw:seed}=JSON.parse(txt.decode(bytes.subarray(4,4+n)))
 const info={date,airport,year,count,draw,id}
 check(validInfo39(info)&&date===course.date&&airport===course.a.id&&seed===draw&&year<=+date.slice(0,4))
 check(Array.isArray(sizes)&&sizes.length===5)
 let pos=4+n
 const data=sizes.map((len,k)=>{
   check(Number.isInteger(len)&&len>64&&len<=limit[k])
   const piece=bytes.subarray(pos,pos+len)
   pos+=len
   check(piece.length===len)
   return piece
 })
 check(pos===bytes.length)
 const map=JSON.parse(txt.decode(data[0])),src=JSON.parse(txt.decode(data[4]))
 check(map.id===airport&&map.buildings.length===count&&map.source.alignment.runway===course.a.rwy)
 check(src.airport===airport&&src.date===date&&src.draw===draw&&src.year===year&&src.imagery&&src.credits?.length)
 for(const i of [1,3])check(txt.decode(data[i].subarray(0,4))==='RIFF'&&txt.decode(data[i].subarray(8,12))==='WEBP')
 check(txt.decode(data[2].subarray(4,8))==='ftyp')
 return {info,data}
}
export const file39=/^\/scenery\/(20\d\d-\d\d-\d\d)\/([0-9a-f]{64})\/(map\.json|ground\.webp|movie\.mp4|poster\.webp|sources\.json)$/
export class SceneryShelf{
 constructor(state){
  this.storage=state.storage
  this.sql=state.storage.sql
  this.sql.exec('CREATE TABLE IF NOT EXISTS releases(date TEXT PRIMARY KEY,id TEXT NOT NULL,info TEXT NOT NULL,live INTEGER NOT NULL)')
  this.sql.exec('CREATE TABLE IF NOT EXISTS pieces(date TEXT,part INTEGER,seq INTEGER,body BLOB,PRIMARY KEY(date,part,seq))')
 }
 fetch(req){
  const path=new URL(req.url).pathname,today=day()
  if(path==='/list'){
    const rows=this.sql.exec('SELECT info FROM releases WHERE date BETWEEN ? AND ? AND live=1 ORDER BY date',iso38(today,-2),iso38(today,3)).toArray()
    return answer(rows.map(r=>JSON.parse(r.info)))
  }
  if(path==='/api/publish39'&&req.method==='POST')return this.receive(req)
  const m=file39.exec(path)
  if(!m)return fail(404)
  const [,date,id,name]=m
  const idx=parts39.indexOf(name)
  const row=this.sql.exec('SELECT id FROM releases WHERE date=?',date).toArray()[0]
  if(row?.id!==id)return fail(404)
  const parts=this.sql.exec('SELECT body FROM pieces WHERE date=? AND part=? ORDER BY seq',date,idx).toArray().map(r=>r.body)
  if(!parts.length)return fail(404)
  const data=new Blob(parts)
  const headers={'Content-Type':mime[idx],'Cache-Control':'public, max-age=604800, immutable','X-Content-Type-Options':'nosniff',
   'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Accept-Ranges':'bytes','Content-Length':String(data.size)}
  const range=req.headers.get('range')
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range)
    if(!match||(!match[1]&&!match[2]))return fail(416)
    const first=match[1]?Number(match[1]):Math.max(0,data.size-Number(match[2]))
    const last=match[1]&&match[2]?Math.min(data.size-1,Number(match[2])):data.size-1
    if(first>last||first>=data.size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+data.size}})
    headers['Content-Range']='bytes '+first+'-'+last+'/'+data.size
    headers['Content-Length']=String(last-first+1)
    return new Response(req.method==='HEAD'?null:data.slice(first,last+1),{status:206,headers})
  }
  return new Response(req.method==='HEAD'?null:data,{headers})
 }
 async receive(req){
   const h=k=>req.headers.get('x-arc-'+k)
   const id=h('id'),date=h('date'),draw=Number(h('validated-draw'))
   const previous=()=>this.sql.exec('SELECT id,live FROM releases WHERE date=?',date).toArray()[0]
   if(!draw||date<=day()||date>day(3))return fail(409)
   if(h('operation')==='activate'){
     if(previous()?.id!==id)return fail(409)
     this.sql.exec('UPDATE releases SET live=1 WHERE date=? AND id=?',date,id)
     return answer({active:true,id})
   }
   const size=Number(req.headers.get('content-length'))
   if(!Number.isInteger(size)||size<1024||size>max)return fail(413)
   const bytes=new Uint8Array(await req.arrayBuffer())
   if(bytes.length!==size||await digest(bytes)!==id)return fail(422)
   if(previous()?.id===id)return answer({ready:true,id})
   if(previous()?.live||date<=day())return fail(409)
   let parsed
   try{parsed=parse39(bytes,id,daily(date,draw),draw)}catch{return fail(422)}
   this.storage.transactionSync(()=>{
     const keep=day(-39)
     this.sql.exec('DELETE FROM pieces WHERE date<? OR date=?',keep,date)
     this.sql.exec('DELETE FROM releases WHERE date<? OR date=?',keep,date)
     this.sql.exec('INSERT INTO releases VALUES(?,?,?,0)',date,id,JSON.stringify(parsed.info))
     parsed.data.forEach((data,idx)=>{
       for(let p=0;p<data.length;p+=480000)
         this.sql.exec('INSERT INTO pieces VALUES(?,?,?,?)',date,idx,p,data.slice(p,p+480000).buffer)
     })
   })
   return answer({ready:true,id})
 }
}
export async function assets39(request,env,ctx,forecast){
 const url=new URL(request.url),path=url.pathname
 const shelf=(cloud=false)=>env.SCENERY.getByName(cloud?'cloud40':'packs')
 if(path==='/api/publish39'){
   if(request.method!=='POST')return fail(405)
   if(request.headers.has('content-encoding'))return fail(415)
   const cloud=request.headers.has('Authorization')
   const ticket=cloud?await github39(request):await authorize39(request,env.SCENERY_PUB)
   if(!ticket)return fail(403)
   const dispatch=await forecast()
   const draw=dispatch.rows.find(([d])=>d===ticket.date)?.[1]
   if(!draw||ticket.date<=dispatch.utc||ticket.date>iso38(dispatch.utc,3))return fail(409)
   const copy=new Request(request)
   copy.headers.delete('Authorization')
   copy.headers.set('x-arc-validated-draw',String(draw))
   return shelf(cloud).fetch(copy)
 }
 if(!file39.test(path))return fail(404)
 if(!['HEAD','GET'].includes(request.method))return fail(405)
 const cacheable=request.method==='GET'&&!request.headers.has('Range')&&typeof caches!=='undefined'
 const key=url.origin+path
 if(cacheable){
   const hit=await caches.default.match(key)
   if(hit)return hit
 }
 let r=await shelf(true).fetch(request.clone())
 if(r.status===404)r=await shelf().fetch(request)
 if(cacheable&&r.status===200)ctx.waitUntil(caches.default.put(key,r.clone()).catch(()=>{}))
 return r
}
