import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {first38,salt38,initial38,iso38,register38} from './public/rotation38.js'
import {daily} from './public/flight.js'
import {dailyDesk38,choose38} from './functions/plan38.js'
import {inspect37} from './dispatch37.mjs'
import {loadSite} from './public/geography.js'
import {city38} from './public/scene38.js'

function store(){
 const db=new DatabaseSync(':memory:')
 const sql={exec(query,...args){
   const stmt=db.prepare(query)
   if(query.startsWith('SELECT'))return {toArray:()=>stmt.all(...args)}
   stmt.run(...args)
 }}
 return sql
}

test('Published snapshots are immutable and malformed packs apply nothing',()=>{
 for(const [d,s] of Object.entries(initial38)){
   assert.equal(daily(d).seed,s+1000000)
   assert.deepEqual(daily(d,s),daily(d))
   assert.notDeepEqual(daily(d,0),daily(d))
 }
 for(const rows of [[['2027-01-06',12],[first38,2]],[['2027-02-30',1]],[[first38,-1]],
   [['2027-01-06',1],['2027-01-06',2]],[[first38,2147483648]],[[{},128]]]){
   assert.equal(register38(rows),false)
   assert.equal(salt38('2027-01-06'),0)
 }
})
test('UTC roll inserts one new day at a time and reuses the SQLite snapshot after retry',()=>{
 const sql=store(),d=iso38(first38,-1),fixed=Object.entries(initial38)
 const noDraw=()=>{throw Error('rerolled')}
 assert.deepEqual(dailyDesk38(sql,d,noDraw),{utc:d,rows:fixed})
 let r=270000
 const next=dailyDesk38(sql,first38,()=>++r)
 assert.deepEqual(next.rows.slice(0,3),fixed)
 assert.equal(next.rows[3][0],'2027-01-01')
 assert.equal(next.rows[3][1],r)
 assert.deepEqual(dailyDesk38(sql,first38,noDraw),next)
 assert.equal(sql.exec('SELECT * FROM weather38').toArray().length,4)
 for(let i=1;i<10;i++){
  const utc=iso38(first38,i),desk=dailyDesk38(sql,utc,()=>++r)
  assert.equal(desk.rows.at(-1)[0],iso38(utc,3))
  assert.equal(desk.rows.filter(([d])=>d>utc).length,3)
  assert.equal(sql.exec('SELECT * FROM weather38').toArray().length,i+4)
  assert.deepEqual(dailyDesk38(sql,utc,noDraw),desk)
 }
})
test('Varied conditions respect the terrain, weekend and wind limits',()=>{
 let r=42
 const previous=[]
 for(let i=0;i<75;i++){
   const date=iso38(first38,i)
   const c=daily(date,choose38(date,previous,()=>1+((r=Math.imul(r,1664525)+1013904223)>>>1)))
   if(c.hard)assert.ok(Math.abs(c.cross)>=16)
   if(c.objective===4)assert.ok(Math.abs(c.cross)>=10)
   assert.ok(c.target<=c.a.len-180&&Math.abs(c.cross)<=25)
   assert.ok(!(c.vis==='Fog'&&c.time==='Night'&&Math.abs(c.cross)>20))
   previous.push(c)
 }
 assert.equal(new Set(previous.map(c=>c.time)).size,3)
 assert.ok(previous.some(c=>c.wet)&&previous.some(c=>!c.wet))
})
test('Three distinct mapped previews land through the server validator, with finite real 3D meshes',async()=>{
 const conditions=[]
 for(const d of Object.keys(initial38)){
   const c=daily(d)
   const geo=await loadSite(c.a)
   const extra=city38(geo,()=>true,{add(){}},()=>{})
   assert.ok(extra.records.length>3500)
   assert.ok(extra.mesh.attributes.position.array.every(Number.isFinite))
   assert.ok(extra.mesh.attributes.normal.array.every(Number.isFinite))
   extra.mesh.dispose()
   const audit=await inspect37(d)
   assert.ok(audit.qa.serverValidated&&audit.qa.objective)
   conditions.push(c.time)
 }
 assert.deepEqual(conditions,['Day','Dusk','Night'])
})
