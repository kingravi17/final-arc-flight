import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {nativeApi,eraseFlightHistory} from './functions/erase25.js'
import {callsign25,publicRow25} from './public/board.js'
import {createLog} from './public/recorder.js'
import {daily,start} from './public/flight.js'
const pilot='d'.repeat(32),other='b'.repeat(32),proof='a'.repeat(32)
test('Stored text and pilot IDs cannot appear on public boards',()=>{
 const a=publicRow25({id25:pilot,name:'old nickname',score:500})
 assert.deepEqual(a,{name:callsign25(pilot),score:500})
 assert.notEqual(a.name,callsign25(other))
 assert.match(a.name,/^[A-Za-z]+ [0-9]{6}$/)
})
test('Only bundled app origins receive native CORS permission',async()=>{
 const serve=async()=>Response.json({ok:true})
 for(const origin of ['https://appassets.androidplatform.net','finalarc://localhost','https://fake.example','null']){
  const yes=!/fake|null/.test(origin)
  for(const method of ['OPTIONS','GET','POST','DELETE']){
   const r=await nativeApi(new Request('https://test/api/erase',{headers:{origin},method}),serve)
   assert.equal(r.headers.get('Access-Control-Allow-Origin'),yes?origin:null)
   assert.equal(r.status,method==='OPTIONS'?(yes?204:403):200)
   assert.ok(!r.headers.get('Access-Control-Allow-Credentials'))
  }
 }
})
test('Only a device and matching private receipt can remove its own published flights',()=>{
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync('schema.sql','utf8'))
 const sql={exec:(q,...a)=>{const rows=db.prepare(q).all(...a);return {toArray:()=>rows}}}
 for(const [p,id] of [[pilot,proof],[other,'3'.repeat(32)]]){
   sql.exec('INSERT INTO flights(pilot,attempt) VALUES(?,?)',p,id)
   sql.exec('INSERT INTO callsigns(pilot) VALUES(?)',p)
   sql.exec("INSERT INTO journeys(pilot,attempt,day,mode,mission,airport,dest,outcome,reason,seconds,path,craft,seq,stamp,source,stats) VALUES(?,?,'2026-12-25','daily',-1,'BOM','','failure','',60,'[]',0,3,300,'','{}')",p,id)
 }
 function remove(p,id){
   const req=new Request('http://test/api/erase',{method:'DELETE',headers:{'X-Arc-Pilot':p,'X-Arc-Erase':id}})
   return eraseFlightHistory(req,sql,fn=>fn()).status
 }
 assert.equal(remove(other,proof),403)
 assert.equal(remove(pilot,other),403)
 assert.equal(remove('',''),400)
 assert.equal(remove(pilot,proof),200)
 assert.equal(remove(pilot,proof),403)
 for(const table of ['callsigns','flights','journeys'])assert.deepEqual(db.prepare('SELECT pilot FROM '+table).all().map(e=>e.pilot),[other])
 db.close()
})
test('New installs and upgrades stay local until opt-in. Revocation pauses the queue.',async()=>{
 const prev={window:globalThis.window,fetch:globalThis.fetch,online:Object.getOwnPropertyDescriptor(navigator,'onLine')}
 const events={},posts=[]
 try{
   globalThis.window={addEventListener:(k,h)=>events[k]=h,setTimeout:()=>{}}
   Object.defineProperty(navigator,'onLine',{value:true,writable:true,configurable:true})
   globalThis.fetch=async (url,o)=>{if(o.method==='POST')posts.push(JSON.parse(o.body));return Response.json({ok:true,saved:true})}
   const map={}
   let n=0
   const journal=createLog(pilot,()=>String(++n).padStart(32,'0'),k=>map[k],(k,v)=>map[k]=v)
   const run=()=>{const c=daily();const rec=journal.begin(c,start(c));rec.end('Exited')}
   const wait=()=>new Promise(ok=>setImmediate(ok))
   assert.equal(journal.enabled(),false)
   run();map.shareFlights13=true;run();await wait()
   assert.equal(posts.length,0)
   journal.change(true)
   run();await wait()
   assert.ok(posts.length>0)
   const total=posts.length
   navigator.onLine=false
   run();await wait()
   journal.change(false)
   navigator.onLine=true
   run();await events.online();await wait()
   assert.equal(posts.length,total)
   journal.change(true);await wait();await journal.sync()
   assert.ok(posts.length>total)
   assert.ok(posts.every(r=>[3,4].includes(+r.attempt)))
   journal.change(false)
   assert.ok((await journal.local()).some(r=>r.private))
 }finally{
   globalThis.window=prev.window;globalThis.fetch=prev.fetch
   if(prev.online)Object.defineProperty(navigator,'onLine',prev.online);else delete navigator.onLine
 }
})
