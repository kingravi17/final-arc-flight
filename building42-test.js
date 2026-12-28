import {test} from 'node:test'
import assert from 'node:assert/strict'
import {city38} from './public/scene38.js'
import {mappedMaterial41} from './public/facades41.js'
import {facade} from './public/skyline.js'
import {daily} from './public/flight.js'
import {loadSite} from './public/geography.js'

test('Each mapped building occupies a contiguous, bounded range for near shadows',async()=>{
  for(const date of ['2026-12-29','2026-12-30','2026-12-31']){
    const site=await loadSite(daily(date).a)
    const {mesh,records}=city38(site,()=>true,{add(){}},()=>{})
    const ranges=mesh.userData.ranges42
    assert.ok(ranges instanceof Float32Array)
    assert.equal(ranges.length,records.length*8)
    const {position}=mesh.attributes
    let offset=0
    for(let i=0;i<ranges.length;i+=8){
      const [minX,maxX,minZ,maxZ,minY,maxY,start,count]=ranges.subarray(i,i+8)
      assert.equal(start,offset)
      assert.ok(count>0&&count%3===0)
      for(let j=start;j<start+count;j++){
        const v=mesh.index.array[j]
        const x=position.getX(v),z=position.getZ(v),y=position.getY(v)
        assert.ok(x>=minX-.001&&x<=maxX+.001&&z>=minZ-.001&&z<=maxZ+.001&&y>=minY-.001&&y<=maxY+.001)
      }
      offset+=count
    }
    assert.equal(offset,mesh.index.count)
    mesh.dispose()
  }
})

test('Survey winding preserves room direction, real metre spacing and obstacle height',()=>{
  const points=[[240,-180],[257,-185],[264,-161],[246,-157]]
  for(const ring of [points,[...points].reverse()]){
    const geo={id:'SFO',altitude:()=>15,detail38:{buildings:[[450,24,ring.flat(),1,0]]}}
    const contacts=[]
    const {mesh}=city38(geo,()=>true,{add:(...row)=>contacts.push(row)},()=>{})
    assert.equal(contacts.length,1)
    assert.equal(contacts[0][4],39)
    assert.deepEqual(contacts[0][6],ring.flat())
    const {position,normal,metric41,uv}=mesh.attributes
    let walls=0
    for(let i=0;i<position.count;i++){
      assert.ok(position.getY(i)<=39)
      if(normal.getY(i)!==0||uv.getY(i)>=5)continue
      const dx=position.getX(i+1)-position.getX(i)
      const dz=position.getZ(i+1)-position.getZ(i)
      const tangent=dx*normal.getZ(i)-dz*normal.getX(i)
      const delta=(metric41.getX(i+1)-metric41.getX(i))/16
      assert.ok(Math.abs(tangent-delta)<.032)
      assert.equal(Math.abs(delta),metric41.getZ(i)/16)
      assert.equal(metric41.getY(i+2)/16,24)
      walls++
      i+=3
    }
    assert.equal(walls,4)
    mesh.dispose()
  }
})

test('Survey, airport and district interiors use the same offline-capable shader',()=>{
  for(const time of ['Day','Dusk','Night']){
    const c={...daily('2026-12-30'),time}
    const sky={name:'test environment'}
    for(const material of [mappedMaterial41(c,sky),facade(c,true,sky),facade(c,false,sky)]){
      const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'}
      material.onBeforeCompile(s)
      assert.equal(s.uniforms.sky41.value,sky)
      assert.equal(s.uniforms.materials42,undefined)
      assert.equal(material.defines?.FA_MATERIAL42,undefined)
      assert.match(s.fragmentShader,/#ifdef FA_MATERIAL42/)
      assert.match(s.fragmentShader,/textureLod\(materials42/)
      assert.match(s.fragmentShader,/vec3 interior=room42\(/)
      assert.match(s.fragmentShader,/coping42\(/)
      // Three only injects USE_INSTANCING into the vertex shader. Checking
      // it in a fragment shader silently disables every procedural window.
      assert.doesNotMatch(s.fragmentShader,/#ifdef USE_INSTANCING/)
      assert.doesNotMatch(s.fragmentShader,/uniform float time/)
      material.dispose()
    }
  }
})

test('Only low-detail cruise buildings offset the buried 100 metre skirt',()=>{
  const c={...daily('2026-12-29'),sector:1}
  const route=facade(c),airport=facade(c,true),terminal=facade({...c,sector:2})
  assert.equal(route.defines.FA_ROUTE42,1)
  assert.equal(airport.defines?.FA_ROUTE42,undefined)
  assert.equal(terminal.defines?.FA_ROUTE42,undefined)
  for(const m of [route,airport,terminal])m.dispose()
})
