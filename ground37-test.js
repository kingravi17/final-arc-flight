import test from 'node:test'
import assert from 'node:assert/strict'
import {addSigns37,boards37,fieldGuard37,hallFace37,paintFields37,plotMask37,roadVehicle37} from './public/ground37.js'
import {loadSite} from './public/geography.js'
import {obstacles} from './public/fleet.js'
import ports from './public/ports.js'

function mockCanvas(){
  const ops=[]
  const gradient={addColorStop(){}}
  const g=new Proxy({createLinearGradient:()=>gradient},{
    get:(t,k)=>t[k]??((...args)=>ops.push([k,...args]))
  })
  return {g,ops}
}

test('Field exclusion respects concave outlines, set-back corners and unmapped sites',()=>{
  const fields=[['farm',[-100,0,100,0,100,80,-20,80,-20,180,-100,180]]]
  const occupied=fieldGuard37(fields)
  assert.equal(occupied(60,40,12,10),true)
  assert.equal(occupied(-80,148,12,10),true)
  assert.equal(occupied(80,150,12,10),false)
  assert.equal(occupied(110,152,200,200),true)
  assert.equal(occupied(9000,-6000,12,10),false)
  assert.equal(fieldGuard37([]),null)
})

test('Farms follow the mapped axis, fields and a single combined mask preserve existing airport pavement passes',()=>{
  const fields=[['farm',[30,90,130,190,90,230,-10,130]],['sand',[50,65,75,114,96,87]]]
  const {ops,g}=mockCanvas()
  paintFields37(g,fields)
  assert.equal(ops.filter(o=>o[0]==='fill').length,2)
  const angle=ops.find(o=>o[0]==='rotate')[1]
  assert.ok(Math.abs(Math.tan(angle)-1)<1e-6)
  assert.ok(ops.some(o=>o[0]==='clip'))
  assert.ok(ops.filter(o=>o[0]==='fillRect').length<=58)
  const mask=mockCanvas()
  plotMask37(mask.g,fields)
  assert.equal(mask.ops.filter(o=>o[0]==='fill').length,1)
  assert.equal(mask.ops.filter(o=>o[0]==='closePath').length,2)
})

test('Terminal identification panels use the runway-facing edge for either polygon winding',()=>{
  for(const ring of [[200,10,275,10,275,160,200,160],[200,10,200,160,275,160,275,10,200,10]]){
    const panel=hallFace37(ring,12,10)
    assert.ok(panel.x<200 && panel.x>198)
    assert.equal(panel.nx,-1)
    assert.equal(panel.z,85)
    assert.ok(panel.y+panel.height/2<22)
    assert.ok(panel.y-panel.height/2>12)
  }
  assert.equal(hallFace37([20,10,60,10,60,180,20,180],0,12),undefined)
})

test('Only mapped signs are emitted outside runway buffers. Faces point outwards and collision covers the board.',()=>{
  const osm={boards37:[
    [34,710,0,8,'billboard'],[900,731,0,9,'information'],
    [210,436,Math.PI*.5,10,'billboard'],[-460,848,null,null,'information'],
    [650,780,null,8,'billboard'],[1988,340,null,8,'billboard']
  ], roads:[[12,[-460,811,-260,811]]]}
  const data={osm,altitude:()=>4,ground:x=>x===900?7:3}
  const panels=boards37(data,x=>x!==650)
  assert.equal(panels.length,2)
  const boxes=[],structures=obstacles(),scene={add(m){this.signs=m}}
  const texture=(w,h,fn)=>{assert.equal(w*h,163840);fn(mockCanvas().g);return null}
  addSigns37({a:{id:'XYZ',city:'Example'},time:'Day'},scene,texture,boxes,structures,[],panels)
  const {normal,position}=scene.signs.geometry.attributes
  assert.equal(position.count,16)
  for(const [i,panel] of panels.entries()){
    assert.ok(structures.roof(panel.x,panel.z)>panel.y)
    assert.ok(Math.abs(normal.getX(i*8)-panel.nx)<.001)
    assert.ok(Math.abs(normal.getZ(i*8)+panel.nz)<.001)
  }
  assert.equal(structures.roof(34,710),-Infinity)
  assert.equal(scene.signs.userData.surveyed,2)
  assert.equal(scene.signs.userData.illustrative,0)
  scene.signs.geometry.dispose()
  scene.signs.material.dispose()
})

test('Airport signs stay bounded on every site, grounded and clear of the runway centreline',async()=>{
  let rendered=0,mapped=0,farms=0
  for(const a of ports){
    const m=await loadSite(a)
    const protect=(x,z,margin)=>Math.hypot(x,z-Math.min(a.len,Math.max(0,z)))>margin
    const rows=boards37(m,protect)
    assert.ok(rows.length<=24)
    for(const p of rows){
      assert.ok(m.osm.boards37.some(([x,z])=>x===p.x&&z===p.z))
      assert.ok(Math.abs(p.x)>=152 && p.floor===m.altitude(p.x,p.z))
      assert.ok(Number.isFinite(p.nx+p.nz+p.y+p.width))
    }
    if(rows.length)rendered++
    if(m.osm.fields37?.length)mapped++
    if(m.osm.fields37?.some(([kind])=>kind==='farm'))farms++
  }
  assert.ok(rendered>8)
  assert.ok(mapped>=30)
  assert.ok(farms>5)
})

test('Nearby traffic uses bounded silhouettes and keeps the mapped road bearing',()=>{
  const cars=[]
  roadVehicle37(cars,500,800,0,.315,.42,true)
  assert.equal(cars.length,3)
  assert.ok(cars.every(c=>c[0]===500&&c[1]===800&&c[7]===.315&&c[2]+c[4]<2.4))
  roadVehicle37(cars,500,800,0,.315,.42,false)
  assert.equal(cars.length,4)
  assert.equal(cars[3][6],cars[0][6])
})
