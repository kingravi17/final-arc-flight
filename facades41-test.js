import {test} from 'node:test'
import assert from 'node:assert/strict'
import {city38} from './public/scene38.js'
import {mappedMaterial41,plot41} from './public/facades41.js'
import {facade} from './public/skyline.js'
import {loadSite} from './public/geography.js'
import ports from './public/ports.js'

test('All three embedded surveys keep one indexed mesh with bounded extra roof faces',async()=>{
  for(const id of ['HYD','SFO','ZRH']){
    const geo=await loadSite(ports.find(a=>a.id===id))
    let obstacles=0
    const {mesh,records}=city38(geo,()=>true,{add(){obstacles++}},()=>{})
    assert.equal(records.length,obstacles)
    assert.ok(records.length>3500)
    const {uv,position,normal,metric41}=mesh.attributes
    assert.ok(mesh.index&&mesh.groups.length===0)
    assert.ok(mesh.userData.detailTriangles>0&&mesh.userData.detailTriangles<=4800)
    assert.ok(mesh.userData.hippedRoofs>0&&mesh.userData.hippedRoofs<=400)
    assert.ok(metric41.array instanceof Int16Array)
    assert.equal(metric41.array.byteLength,6*position.count)
    assert.ok(metric41.array.byteLength<1_000_000)
    assert.equal(uv.count,position.count)
    const kinds=new Set(),styles=new Set()
    for(let i=0;i<uv.count;i++){
      const style=uv.getY(i)
      styles.add(style)
      kinds.add(Math.floor(style))
      if(style<5&&normal.getY(i)===0)assert.ok(metric41.getZ(i)>0)
    }
    assert.deepEqual([...kinds].sort(),[0,1,2,3,4,5,6])
    assert.ok(styles.size>.99*records.length)
    mesh.dispose()
  }
})
test('Roof equipment fits within the original collision envelope and skips notches',()=>{
  const ring=[[0,0],[30,0],[30,27],[20,27],[20,7],[9,7],[9,27],[0,27]].map(([x,y])=>({x,y}))
  assert.equal(plot41('HYD',15,16,500,10,ring,4800).plant,0)
  const pts=[-20,-10,20,-10,20,10,-20,10]
  const site={id:'HYD',detail38:{buildings:[[800,12,pts,1,0]]},altitude:()=>257}
  const {mesh}=city38(site,()=>true,{add(x,z,w,d,h){assert.equal(h,269)}},()=>{})
  assert.ok(mesh.userData.detailTriangles>0)
  const {position,uv}=mesh.attributes
  for(let i=0;i<position.count;i++){
    assert.equal(uv.getX(i),12)
    assert.ok(position.getY(i)<=269)
    assert.ok(Math.abs(position.getX(i))<=20&&Math.abs(position.getZ(i))<=10)
  }
  mesh.dispose()
})
test('Daily maps, airport glazing and instanced blocks reuse the same sky and support offline fallback',()=>{
  for(const time of ['Day','Night','Dusk']){
    const c={a:ports.find(a=>a.id==='ZRH'),time}
    for(const sky of [{},null]){
      for(const m of [mappedMaterial41(c,sky),facade(c,false,sky),facade(c,true,sky)]){
        const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'}
        m.onBeforeCompile(shader)
        assert.equal(shader.uniforms.sky41?.value,sky??undefined)
        assert.equal(!!m.defines?.SKY41,!!sky)
        assert.match(shader.fragmentShader,/textureLod\(sky41/)
        assert.match(shader.fragmentShader,/glass41\(/)
        m.dispose()
      }
    }
  }
})
