import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {authorize39,message39,SceneryShelf,parse39} from './functions/shelf39.js'
import {day,daily} from './public/flight.js'
import {register38} from './public/rotation38.js'
import {registerPacks39,movie39,asset39} from './public/packs39.js'
import {encode39} from './publisher39.mjs'

const date='2026-12-29',draw=1267313832,airport='HYD',year=2026,count=4000
const read=name=>readFileSync('public/'+name)
const header={date,draw,airport,year,count}
const files=[Buffer.from(read('detail38-HYD.js').toString().replace('export default ','')),read('aerial38-HYD.webp'),read('fly38-HYD.mp4'),read('still38-HYD.webp'),Buffer.from(JSON.stringify({...header,imagery:{},credits:['Sentinel-2']}))]
const data=encode39(header,files)
test('Publisher accepts a fresh signature for one operation and digest only',async()=>{
 const keys=generateKeyPairSync('ed25519')
 const publicKey=keys.publicKey.export({format:'jwk'}).x
 const check=async (time,override={})=>{
   const signature=sign(null,Buffer.from(message39('stage',date,data.id,time)),keys.privateKey).toString('base64')
   const headers={'x-arc-operation':'stage','x-arc-id':data.id,'x-arc-issued':time,'x-arc-date':date,'x-arc-signature':signature,...override}
   return authorize39(new Request('https://local',{headers}),publicKey)
 }
 const t=Date.now()
 assert.equal((await check(t)).id,data.id)
 for(const o of [{'x-arc-operation':'activate'},{'x-arc-date':'2026-12-31'},{'x-arc-id':'0'.repeat(64)},{'x-arc-signature':''}])assert.equal(await check(t,o),null)
 assert.equal(await check(t-360000),null)
})
test('Cross-airport payloads, scripts, truncated files and incorrect draws cannot pass',()=>{
 assert.throws(()=>parse39(data.bundle,data.id,daily(date),1))
 assert.throws(()=>parse39(data.bundle.subarray(0,-20),data.id,daily(date),draw))
 assert.throws(()=>encode39({...header,airport:'SFO'},files))
 assert.throws(()=>encode39(header,[Buffer.from('alert(1)'.repeat(10)),...files.slice(1)]))
})
function mockStore(){
 const db=new DatabaseSync(':memory:')
 const state={transactionSync:fn=>{db.exec('BEGIN');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}},sql:{exec(q,...args){
  const s=db.prepare(q)
  if(q.startsWith('SELECT'))return {toArray:()=>s.all(...args)}
  s.run(...args.map(b=>b instanceof ArrayBuffer?new Uint8Array(b):b))
 }}}
 return new SceneryShelf({storage:state})
}
test('Staging hides a bundle until activation, protects the live copy and serves video ranges',async()=>{
 const real=Date.now
 Date.now=()=>Date.parse('2026-12-28T06:00Z')
 try{
  const shelf=mockStore()
  const put=(op,item=data,body=item.bundle)=>shelf.fetch(new Request('https://local/api/publish39',{method:'POST',body,headers:{
    'content-length':body.length,'x-arc-validated-draw':String(draw),'x-arc-id':item.id,'x-arc-date':date,'x-arc-operation':op}}))
  const list=()=>shelf.fetch(new Request('https://local/list')).json()
  const get=range=>shelf.fetch(new Request('https://local/scenery/'+date+'/'+data.id+'/movie.mp4',{headers:range?{range}:{}}))
  assert.equal((await put('activate')).status,409)
  const broken=Buffer.from(data.bundle);broken[300]^=2
  assert.equal((await put('stage',data,broken)).status,422)
  assert.equal((await put('stage')).status,200)
  assert.equal((await put('stage')).status,200)
  assert.deepEqual(await list(),[])
  assert.equal(get('bytes=9999999999-').status,416)
  assert.deepEqual(Buffer.from(await get('bytes=0-63').arrayBuffer()),files[2].subarray(0,64))
  assert.deepEqual(Buffer.from(await get('bytes=-80').arrayBuffer()),files[2].subarray(-80))
  assert.equal((await put('activate')).status,200)
  assert.deepEqual(await list(),[data.info])
  const alt=encode39(header,[...files.slice(0,-1),Buffer.concat([files[4],Buffer.from(' ')])])
  assert.equal((await put('stage',alt)).status,409)
  Date.now=()=>real()+(Date.parse('2026-12-29T01:00Z')-real())
  assert.equal(day(),date)
  assert.equal((await put('stage')).status,409)
 }finally{Date.now=real}
})
test('A new date uses its own content-addressed URL and rejects a stale or malformed package',()=>{
 assert.ok(register38([[date,draw]]))
 assert.ok(registerPacks39([data.info]))
 assert.equal(asset39(movie39(daily(date)),'map.json'),'./scenery/'+date+'/'+data.id+'/map.json')
 assert.equal(movie39(daily('2026-12-30')),null)
 assert.equal(registerPacks39([{...data.info,id:'../app.js'}]),false)
 assert.equal(registerPacks39([{...data.info,draw:9}]),false)
})
