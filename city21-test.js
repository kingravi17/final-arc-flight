import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {skyline, districtProfile22, urbanProfile, cityProfile, facade} from './public/skyline.js'
import ports from './public/ports.js'

const c = {a:ports.find(a=>a.id==='BOM'),time:'Day'}
test('Six new profiles stay within collision volumes and share one material',()=>{
  const plots=new Map()
  for(let i=0;i<1500;i++){
    const item=[2000+(i%9)*34,4200-i*19,0,28,i%3===0?26:84,26,0xafafaf,.1]
    const shape=urbanProfile(c,item,0)
    if(shape>=36)plots.set(shape,item)
    assert.equal(shape,urbanProfile(c,item,0))
    for(const special of ['crown','civic','annex','podium']){
      const reserved=[...item]
      reserved[special]=1
      assert.equal(urbanProfile(c,reserved,12),12)
    }
  }
  assert.deepEqual([...plots.keys()].sort(),[36,37,38,39,40,41])
  const materials=new Set(), geometries=new Set()
  skyline(c,[...plots.values()],(items,g,m)=>{
    if(g.type!=='BufferGeometry')return
    assert.ok(items.length)
    materials.add(m)
    geometries.add(g)
  })
  assert.equal(geometries.size,6)
  assert.equal(materials.size,1)
  geometries.add(cityProfile())
  for (const g of geometries) {
    for(const n of g.attributes.position.array)assert.ok(Math.abs(n)<=.500001)
    const a=g.attributes.normal.array
    for(let i=0;i<a.length;i+=3)assert.ok(Math.abs(Math.hypot(a[i],a[i+1],a[i+2])-1)<.001)
    g.dispose()
  }
  for(const m of materials)m.dispose()
})
test('Day and night support procedural fallback without a GPU atlas',()=>{
  for(const time of ['Day','Dusk','Night']){
    const mat=facade({...c,time},true)
    const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'}
    mat.onBeforeCompile(s)
    assert.ok(!mat.defines?.FA_CITY21)
    assert.equal(s.uniforms.faPlate,undefined)
    assert.match(s.fragmentShader,/faHash/)
    mat.dispose()
  }
})
test('Both deployed facade atlases exactly match the private GPU output',()=>{
  const meta=JSON.parse(readFileSync('graphics/render21.json'))
  assert.equal(meta.version,21)
  const files=['cityday21.webp','citynight21.webp']
  assert.deepEqual(Object.keys(meta.files).sort(),files)
  for(const [i,k] of files.entries()){
    const entry=meta.files[k],data=readFileSync('public/'+k)
    assert.deepEqual(entry.dimensions,[1536,1536])
    assert.equal(entry.gpu,i)
    assert.equal(entry.bytes,data.length)
    assert.equal(data.toString('ascii',8,12),'WEBP')
    assert.equal(createHash('sha256').update(data).digest('hex'),entry.sha256)
  }
})

test('District silhouettes break up assigned apartment rows and stay inside original flight collision bounds',()=>{
  const plots = []
  const found = new Set()
  const materials = new Set()
  for(let j=0;j<960;j++){
    const lot=[2200+(j%17)*24,-4320+Math.floor(j/17)*26,0,22,[87,24,11][j%3],20,0x8faabb,.2]
    lot.model=0
    const shape = districtProfile22(c,lot,0)
    assert.equal(shape,districtProfile22(c,lot,0))
    for(const reserved of ['annex','civic','crown','podium']){
      const marker = [...lot]
      marker[reserved]=true
      assert.equal(districtProfile22(c,marker,0),0)
    }
    if (found.has(shape)||shape===0)continue
    found.add(shape)
    plots.push(lot)
  }
  assert.deepEqual([...found].sort(),[42,43,44,45])
  let groups = 0
  skyline(c,plots,(items,g,material)=>{
    if(g.type!=='BufferGeometry')return
    groups++
    materials.add(material)
    const {position,normal}=g.attributes
    for(const coord of position.array) assert.ok(Number.isFinite(coord)&&Math.abs(coord)<=.500001)
    for(let j=0;j<normal.count;j++){
      const length = Math.hypot(normal.getX(j),normal.getY(j),normal.getZ(j))
      assert.ok(length>.999&&length<1.001)
    }
    for(const row of items)assert.ok(row.every(Number.isFinite))
    g.dispose()
  })
  assert.equal(groups,4)
  assert.equal(materials.size,1)
  for(const m of materials)m.dispose()
})
