import test from 'node:test'
import assert from 'node:assert/strict'
import { terminalDesign } from './public/landscape.js'
import { missions, dispatch } from './public/missions.js'
import { replayMarkers } from './public/coach.js'
import { levelDescription, briefingDiagram } from './public/academy20.js'
import { reference } from './public/trace14.js'
import { centreError } from './public/carrier.js'
import { ship } from './public/missions.js'
import ports from './public/ports.js'

test('All 36 airport terminal sets offer distinct sections, scale and accent finishes within the collision envelope',()=>{
 const used=new Set(), kits=new Set()
 for (const {id} of ports) {
   const local=new Set()
   const samples=[]
   for(let i=0;i<36;i++) {
     const s=terminalDesign(id,i/36)
     assert.deepEqual(s,terminalDesign(id,i/36))
     assert.ok(s.spacing>=50 && s.spacing<=81)
     assert.equal(s.levels.length,5)
     assert.equal(s.levels[0],s.levels[4])
     assert.ok(Math.min(...s.levels)>=0)
     assert.equal(Math.max(...s.levels),1)
     used.add(s.form)
     local.add(s.form)
     samples.push([s.spacing,s.form,s.accent])
   }
   assert.equal(local.size,3,id)
   kits.add(JSON.stringify(samples))
 }
 assert.equal(kits.size,36)
 assert.equal(used.size,8)
})

test('The naval mission stays separate from the UTC airport set and has its own guidance and replay',()=>{
 const m=missions.find(x=>x.options.carrier)
 assert.ok(m && !ports.some(a=>a.id===ship.id))
 const c=dispatch(m,2,true)
 assert.ok(c.carrier && c.pilotView && c.aircraft===3)
 assert.match(levelDescription(m).skill,/Carrier/)
 assert.match(briefingDiagram(m),/Wire 3/)
 assert.equal(reference(1,c,{}).at(0),145)
 assert.match(reference(0,c,{z:-200})[1],/3.5° deck/)
 const tape=[{z:-11},{z:4},{z:60,contact:{}},{z:70,wire:2,contact:{}}]
 assert.deepEqual(replayMarkers(c,tape).map(m=>m.label),['Stern','Touchdown','Wire 2'])
})

test('Carrier debrief distinguishes a near-centre deduction from perfect contact',()=>{
 assert.equal(centreError(0),'0 cm')
 assert.equal(centreError(-.035),'4 cm')
 assert.equal(centreError(.001),'Under 1 cm')
 assert.equal(centreError(-1.37),'1.4 m')
})
