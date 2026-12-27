import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {cityKit} from './public/district23.js'
import {urbanPlanner} from './public/architecture25.js'
import shapes from './public/forms25.js'
import wing from './public/wingData25.js'
import {envelope25} from './public/aero25.js'
import ports from './public/ports.js'

test('All 1,728 baked 3D plans have independent wings inside their collision volumes',()=>{
  assert.equal(Object.keys(shapes).length,ports.length)
  const signatures=new Set()
  for(const {id} of ports){
    const plans=shapes[id]
    assert.equal(plans.length,3)
    for(const group of plans) {
      assert.equal(group.length,16)
      for(const shape of group){
        assert.equal(shape.length,3)
        signatures.add(JSON.stringify(shape))
        assert.equal(shape[0][4],1000)
        for(const [x,z,w,d,h,k] of shape){
          assert.ok(w>0&&d>0&&2*Math.abs(x)+w<=1000&&2*Math.abs(z)+d<=1000)
          assert.ok(h>0&&h<=1000&&k>=0&&k<=3)
        }
      }
    }
  }
  assert.equal(signatures.size,1728)
})
test('Placement uses multiple distinct models on homogeneous streets, preserving historic structures',()=>{
  for(const {id} of ports)for(const h of [7,21,59]){
    const place=urbanPlanner(cityKit(id)), repeat=urbanPlanner(cityKit(id))
    const ids=[]
    for(let i=0;i<108;i++){
      const lot=[i*21,-900,0,12,h,15]
      const v=place(lot,0)
      assert.equal(v,repeat(lot,0))
      assert.ok(!ids.slice(-5).includes(v))
      ids.push(v)
    }
    assert.ok(new Set(ids).size>=15)
    assert.equal(place(Object.assign([15,40,0,12,h,12],{civic:true}),0),-1)
  }
})
test('Runtime matches verified GPU files. Load and airbrake increase the indicated stall threshold',()=>{
 const src=JSON.parse(readFileSync('graphics/render25.json','utf8'))
 for(const [name,item] of Object.entries(src.files)){
   const data=readFileSync((name.endsWith('.json')?'graphics/':'public/')+name)
   assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256)
 }
 assert.deepEqual(JSON.parse(readFileSync('graphics/forms25.json','utf8')),shapes)
 assert.deepEqual(JSON.parse(readFileSync('graphics/wing25.json','utf8')).speeds,wing)
 assert.equal(wing.length,315)
 assert.equal(envelope25({flaps:1}).stallKt,116)
 for(const roll of [-52,0,34,52]){
  const base=envelope25({roll}).stallKt
  assert.ok(base>=116)
  assert.ok(envelope25({roll,spoiler:1}).stallKt>base)
  assert.ok(envelope25({roll,flaps:0}).stallKt>base)
  assert.ok(envelope25({roll,slip:6}).safeKt>base)
 }
})
