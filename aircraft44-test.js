import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {airliner} from './public/airframe.js'
import {fleet} from './public/fleet.js'
import {fleetPaint42,serviceCoat44,servicePaint44} from './public/hudsonJet42.js'
import {fighterWidth42} from './public/fighterFinish42.js'

test('One linear service atlas supplies all metal and moving panels without adding draws',()=>{
  for(const [kind,id,hudson] of [['passenger',0,false],['regional',1,false],['cargo',2,false],['hudson',0,true]]){
    const c={hudson,time:'Dusk'},jet=airliner(fleet[id],c,'uhd')
    assert.equal(jet.userData.livery42,kind)
    assert.equal(jet.children.length,19)
    const meshes=jet.children.filter(m=>m.userData.surface44)
    assert.equal(meshes.length,13)
    assert.equal(new Set(meshes.map(m=>m.material)).size,2)
    let triangles=0
    for(const mesh of jet.children){
      const g=mesh.geometry
      triangles+=(g.index?.count??g.attributes.position.count)/3
      if(!mesh.userData.surface44)continue
      const uv=g.attributes.uv
      assert.equal(uv.count,g.attributes.position.count)
      assert.ok(uv.array.every(x=>x>=0&&x<=1))
      if(mesh.userData.surface44!=='gear')assert.ok(uv.array.some(x=>x>0),mesh.userData.surface44)
    }
    assert.ok(triangles<24500)
    const kit=fleetPaint42(fleet[id],c,'uhd',8,false,900)
    const labels=[],noop=()=>{}
    let depth=0,strokes=0
    servicePaint44({
      save(){depth++},restore(){depth--},scale:noop,fillRect:noop,beginPath:noop,
      moveTo:noop,lineTo:noop,stroke(){strokes++},setLineDash:noop,
      fill:noop,roundRect:noop,fillText(s){labels.push(s)}
    },4096,kit)
    assert.equal(depth,0)
    assert.ok(strokes>350);assert.ok(labels.includes('WALKWAY'))
    assert.ok(labels.includes(kit.reg))
  }
})
test('Flap travel preserves cross-section length, UV stations and closed surfaces',()=>{
  const jet=airliner(fleet[0],{time:'Day'},'uhd')
  const [flap]=jet.children.filter(m=>m.userData.surface44==='flap')
  const {position,uv}=flap.geometry.attributes
  assert.ok(position.count>60)
  const p=i=>new T.Vector3().fromBufferAttribute(position,i)
  const trailing=Array.from({length:position.count},(_,i)=>i).find(i=>p(i).x===p(0).x && p(i).z-p(0).z>2.0)
  assert.ok(trailing>0)
  const distance=()=>p(0).distanceTo(p(trailing))
  const stored=uv.array.slice()
  jet.userData.update({t:1,flaps:0,gear:1})
  const chord=distance(),before=p(trailing)
  jet.userData.update({t:2,flaps:1,gear:1})
  assert.ok(Math.abs(chord-distance())<1e-5)
  assert.ok(before.y-p(trailing).y>.55)
  assert.deepEqual(uv.array,stored)
  for(const m of jet.children)for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  const gear=jet.children.find(m=>m.userData.surface44==='gear')
  gear.geometry.computeBoundingBox()
  assert.ok(Math.abs(gear.geometry.boundingBox.min.y)<.00001)
})
test('Plate shader uses one sampler, retains the physical renderer and owns its disposable map',()=>{
  const material=new T.MeshStandardMaterial()
  const map=new T.CanvasTexture({width:4096,height:1024})
  serviceCoat44(material,map)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <clearcoat_normal_fragment_begin>\n#include <lights_physical_fragment>'}
  material.onBeforeCompile(shader)
  assert.equal(shader.uniforms.arcPlate44.value,map)
  assert.equal(material.userData.grain,map)
  assert.equal(shader.fragmentShader.match(/texture2D\(arcPlate44/g).length,1)
  assert.match(shader.fragmentShader,/roughnessFactor/)
  assert.match(shader.fragmentShader,/slope44/)
  assert.match(shader.fragmentShader,/#include <lights_physical_fragment>/)
  const eco=airliner(fleet[0],{time:'Day'},'eco')
  assert.ok(!eco.children.some(m=>m.userData.surface44))
  assert.ok(!airliner(fleet[2]).children.some(m=>m.userData.surface44))
})
test('UHD fighter texture choice honors data saving, memory and GPU caps',()=>{
  assert.equal(fighterWidth42(390,true,8,8192,'uhd',false),4096)
  assert.equal(fighterWidth42(390,true,8,8192,'auto',false),2048)
  assert.equal(fighterWidth42(390,true,4,8192,'uhd',false),2048)
  assert.equal(fighterWidth42(390,true,8,2048,'uhd',false),2048)
  assert.equal(fighterWidth42(390,true,8,8192,'uhd',true),1024)
})

