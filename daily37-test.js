import {test} from 'node:test'
import assert from 'node:assert/strict'
import {day,daily} from './public/flight.js'
import {design37,landscape37} from './public/daily37.js'
import {inspect37} from './dispatch37.mjs'
import {register38} from './public/rotation38.js'
import {loadSite} from './public/geography.js'
import {profile} from './survey37.mjs'
import {survey37} from './public/survey37.js'
import ports from './public/ports.js'

test('UTC handover preserves pre-release conditions and rejects the old seed on new dates',()=>{
 const old=daily('2026-12-28')
 assert.deepEqual([old.a.id,old.time,old.cross,old.objective,old.vis],['BKK','Dusk',11,4,'Clear'])
 assert.equal(design37(old),old)
 const next=daily('2026-12-29')
 assert.equal(next.a.id,'HYD')
 assert.equal(daily(next.date,0).seed,Date.parse(next.date)/86400000+370000)
 assert.equal(next.seed,1268313832)
 assert.equal(landscape37(next.a).type,'fields')
 assert.equal(landscape37(ports.find(a=>a.id==='SFO')).type,'coast')
})
test('Survey, visual theme and runway data agree across the entire rotation',async()=>{
 const types=new Set()
 for(const a of ports){
   const m=await loadSite(a)
   assert.deepEqual(profile(a,m),survey37[a.id])
   types.add(landscape37(a).type)
   assert.ok(Number.isFinite(m.lat)&&Number.isFinite(m.lon))
   assert.ok(m.osm.buildings.length&&m.osm.taxi.length)
 }
 assert.ok(types.size>=5)
})
test('Airport features influence the seeded mission with no dependence on network or locale',()=>{
 const sites=new Set(),goals=new Set(),slots=new Set()
 for(let i=0;i<365;i++){
   const date=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10)
   const c=daily(date)
   assert.deepEqual(c,daily(date))
   if(i<36)sites.add(c.a.id)
   goals.add(c.objective);slots.add(c.time)
   if(c.objective===4)assert.ok(Math.abs(c.cross)>=10)
   if(c.hard)assert.ok(Math.abs(c.cross)>=16)
   assert.ok(c.target<c.a.len&&c.target>400)
 }
 assert.equal(sites.size,36)
 assert.equal(goals.size,5);assert.equal(slots.size,3)
})
test('A complete UTC rotation can land, meet the goal, stop and pass the real score validator', async()=>{
 for(let i=0;i<36;i++){
  const date=new Date(Date.UTC(2026,11,28+i)).toISOString().slice(0,10)
  const r=await inspect37(date)
  assert.equal(r.qa.serverValidated,true)
  assert.ok(r.qa.objective)
 }
})
test('Doha probe carries extra power through the headwind and validates the landing',async()=>{
 const date='2027-04-10'
 assert.ok(register38([[date,1468855262]])) // Synthetic draw confined to this test process.
 const {airport,qa}=await inspect37(date)
 assert.equal(airport,'DOH')
 assert.equal(qa.power,49)
 assert.ok(qa.td>0&&qa.score>0&&!qa.crash&&qa.objective&&qa.serverValidated)
})
