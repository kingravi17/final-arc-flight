import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from './public/three.js'
import {hudsonCity42} from './public/hudsonCity42.js'
import {hudsonBoats42} from './public/hudsonBoats42.js'

function build(time='Dusk',seed=42,erosion42=true){
  const scene=new T.Scene()
  const update=hudsonCity42(scene,{seed,time,erosion42,date:'2026-12-15',a:{id:'JFK',hdg:210}})
  const group=scene.getObjectByName('Hudson waterfront')
  return {scene,group,update,buildings:scene.userData.hudsonSkyline42}
}

test('Both river banks retain distinct profiles and the water renderer gets stable real-scale data',()=>{
  const {buildings}=build()
  assert.ok(buildings.length>3000)
  assert.deepEqual(build('Night',7493).buildings,buildings)
  assert.deepEqual(build('Day',123).buildings,buildings)
  for(const {x,z,w,d,h} of buildings){
    assert.ok(Number.isFinite(x+z+w+d+h))
    assert.ok(Math.abs(x)-w/2>650)
    assert.ok(w>0&&d>0&&h>0)
  }
  for(const side of [-1,1]){
    const bank=buildings.filter(b=>Math.sign(b.x)===side)
    for(let z=-8500;z<=4500;z+=500)assert.ok(bank.some(b=>Math.abs(b.z-z)<250))
    const top=Math.max(...bank.map(b=>b.h))
    assert.ok(side<0?top>=510:top>215&&top<320)
  }
  const east=buildings.filter(b=>b.x<0)
  assert.ok(east.some(b=>b.h===443&&b.z<0&&b.z>-1200))
  assert.ok(east.some(b=>b.h>500&&b.z<-5600))
  assert.ok(east.some(b=>b.h>410&&b.z>1000))
})

test('All rendered vessels match the shared collision list, outside the centre channel',()=>{
  const {scene,group}=build()
  assert.equal(scene.userData.hudsonBoats42,hudsonBoats42)
  const hulls=group.getObjectByName('Hudson hull'),m=new T.Matrix4()
  assert.equal(hulls.count,hudsonBoats42.length*2)
  for(const [i,{x,z,w,h,d}] of hudsonBoats42.entries()){
    assert.ok(Math.abs(x)-w*.51>300&&Math.abs(x)+w*.51<520)
    assert.ok(d>w&&w>0&&h>0)
    hulls.getMatrixAt(2*i,m)
    const centre=new T.Vector3().setFromMatrixPosition(m)
    assert.equal(centre.x,x)
    assert.equal(centre.z,z)
    const scale=new T.Vector3().setFromMatrixScale(m)
    assert.ok(Math.abs(scale.x-w)<.001&&Math.abs(scale.z-d)<.001)
  }
})

test('Bounded instancing, valid geometry and animation without per-frame geometry writes',()=>{
  const {group,update}=build()
  const m=new T.Matrix4()
  let triangles=0,lamps=0
  assert.ok(group.children.length<=38)
  for(const mesh of group.children){
    const geo=mesh.geometry
    for(const attr of Object.values(geo.attributes))assert.ok(attr.array.every(Number.isFinite))
    if(!mesh.isInstancedMesh){
      assert.ok(mesh.isPoints)
      assert.equal(geo.attributes.phase42.count,geo.attributes.position.count)
      lamps+=geo.attributes.position.count
      continue
    }
    const {position,normal}=geo.attributes
    assert.equal(normal.count,position.count)
    triangles+=mesh.count*(geo.index?.count??position.count)/3
    assert.ok(mesh.instanceColor.array.every(Number.isFinite))
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite))
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m)
      assert.ok(m.determinant()>0)
      const extent=Math.abs(m.elements[0])*.5+Math.abs(m.elements[8])*.5
      assert.ok(Math.abs(m.elements[12])-extent>300)
    }
  }
  assert.ok(lamps>200&&lamps<3000)
  assert.ok(triangles<115000)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>\ngl_PointSize = size;',fragmentShader:'#include <opaque_fragment>'}
  group.getObjectByName('Hudson beacons').material.onBeforeCompile(shader)
  assert.ok(shader.uniforms.clock42)
  const versions=group.children.map(o=>o.instanceMatrix?.version)
  for(let i=0;i<120;i++)update({t:i/10})
  assert.equal(shader.uniforms.clock42.value,11.9)
  assert.deepEqual(group.children.map(o=>o.instanceMatrix?.version),versions)
})

test('The hull hits actual walls, harbour slips and towers, without an elevated invisible bank',()=>{
  const {update,buildings}=build(),hit=update.hit42
  const harbour=buildings.find(b=>b.h===541)
  assert.equal(hit(harbour.x,500,-harbour.z,0),true)
  assert.equal(hit(harbour.x,550,-harbour.z,0),false)
  assert.equal(hit(harbour.x,500,harbour.z,0),false)
  // Beside the antenna but above the broad podium.
  assert.equal(hit(-2023,405,990,0),false)
  assert.equal(hit(-2023,100,990,0),true)
  // The low ferry slips are at world Z -2980, upstream is open water.
  assert.equal(hit(605,2,2980,0),true)
  assert.equal(hit(605,45,2980,0),false)
  assert.equal(hit(605,2,-2980,0),false)
  assert.equal(hit(653,2,0,0),true)
  assert.equal(hit(653,70,0,0),false)
  assert.equal(hit(640,8,0,0),false)
  assert.equal(hit(640,8,0,35),true)
  assert.equal(hit(640,8,0,-35),false)
  for(let z=-4500;z<8500;z+=19){
    assert.equal(hit(0,0,z,44),false)
    assert.equal(hit(501,0,z,0),false)
    assert.equal(hit(-501,0,z,0),false)
    assert.equal(hit(650,220,z,0),false)
    assert.equal(hit(-650,220,z,0),false)
  }
})

test('The bank snapshot is independent of rendering metadata, and scene teardown releases it',()=>{
  const {scene,group,buildings,update}=build()
  const harbour=buildings.find(b=>b.h===541)
  const query=[harbour.x,330,-harbour.z,0]
  assert.equal(update.hit42(...query),true)
  harbour.x=0;harbour.h=0
  assert.equal(update.hit42(...query),true)
  group.getObjectByName('Hudson works').geometry.dispose()
  assert.equal(update.hit42(...query),false)
  assert.equal(update.hit42(653,0,0,0),false)
  scene.dispatchEvent({type:'dispose'})
  const next=build()
  assert.equal(next.update.hit42(...query),true)
  next.scene.dispatchEvent({type:'dispose'})
  assert.equal(next.update.hit42(...query),false)
})

test('Hydraulic erosion changes surface response without changing simulation or skyline',()=>{
  const full=build(),lite=build('Dusk',42,false)
  assert.deepEqual(full.buildings,lite.buildings)
  const tidal=full.group.getObjectByName('Hudson tidal')
  const gables=full.group.getObjectByName('Hudson sawRoof')
  assert.ok(tidal.count>=700 && gables.count>=6)
  assert.ok(tidal.material.isMeshStandardMaterial)
  assert.ok(lite.group.getObjectByName('Hudson tidal').material.isMeshLambertMaterial)
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',
    fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>'}
  tidal.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/wet42/)
  assert.match(shader.fragmentShader,/roughnessFactor=mix/)
  assert.match(shader.fragmentShader,/dFdx\(relief42\)/)
  assert.match(shader.vertexShader,/modelMatrix\*instanceMatrix/)
  const glass=full.group.getObjectByName('Hudson slab').material
  assert.ok(glass.isMeshStandardMaterial)
  glass.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/glazing42/)
  for(const x of [0,537,594,624,660,805]){
    for(const z of [-1200,0,772,2920,2980,3040,5800])
      for(const y of [0,4,11,23,60])assert.equal(full.update.hit42(x,y,z),lite.update.hit42(x,y,z))
  }
})
test('Visible lantern, gables and piles on the three ferry berths match the collision grid',()=>{
  const {update}=build()
  for(const z of [2920,2980,3040]){
    assert.equal(update.hit42(641,17,z),true)
    assert.equal(update.hit42(641,55,z),false)
    assert.equal(update.hit42(593,1,z),true)
  }
  assert.equal(update.hit42(641,22,2980),true)
})

test('Crossed crown cutouts keep park trees distinct from the distant ridgeline',()=>{
  const {group}=build()
  const trees=group.children.filter(o=>o.name.startsWith('Hudson tree'))
  assert.equal(trees.length,4)
  assert.ok(trees.every(o=>o.count>50&&o.material.alphaTest>.2&&o.geometry.attributes.uv.count===18))
  assert.equal(new Set(trees.map(o=>o.geometry.attributes.uv.array.slice(0,2).join(','))).size,4)
  assert.equal(build('Night',1,false).group.getObjectByName('Hudson tree0'),undefined)
})

test('Exhaust follows each live core and stops in an unpowered, crashed, or fuel-out flight',async()=>{
  const {exhaustPower42,plumeProjector42,hotSection42}=await import('./public/exhaust42.js')
  const c={cross:18},f={power:100},alive=exhaustPower42(c,f,1)
  assert.equal(alive,1)
  assert.ok(exhaustPower42(c,{power:35},1)<alive*.35)
  assert.equal(exhaustPower42(c,{power:0},1),0)
  for(const side of [-1,1]){
    const fail={...f,engineAt32:14,rightOut32:side>0}
    assert.equal(exhaustPower42(c,fail,side),0)
    assert.equal(exhaustPower42(c,fail,-side),1)
    for(const flags of [{hudson:true},{sortie:{powerOut:true}},{sortie:{id:'energy'}}])
      assert.equal(exhaustPower42(flags,f,side),0)
    for(const flags of [{fuelOut:true},{impact:true},{crash:'ground'}])
      assert.equal(exhaustPower42(c,{...f,...flags},side),0)
  }
  const jet=new T.Group()
  hotSection42(jet)
  assert.equal(jet.children.length,1)
  assert.ok(jet.children[0].material.isMeshStandardMaterial)
  const a=new T.Vector4(), b=new T.Vector4(), cam=new T.PerspectiveCamera(50,1.6,.1,2000)
  cam.position.set(0,8,60)
  cam.lookAt(0,1,0)
  cam.updateMatrixWorld()
  const clip=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
  const project=plumeProjector42()
  project(jet,cam,clip,c,f,1,a,b)
  assert.ok(a.x>.5&&a.w===1&&a.z>b.z&&b.w>0)
  project(jet,cam,clip,c,{...f,fuelOut:true},1,a,b)
  assert.equal(a.w,0)
})
