import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import airports from './public/ports.js'
import {Shape,ShapeGeometry,CanvasTexture,Scene} from './public/three.js'
import {apron} from './public/apron.js'
import {loadSite} from './public/geography.js'

const index=JSON.parse(fs.readFileSync(new URL('./public/detail38.json',import.meta.url)))
const len=(x,z)=>Math.hypot(x,z)
const runs={HYD:['09R',0],SFO:['28R',91.44],ZRH:['16',0]}
for(const [id,[rwy,offset]] of Object.entries(runs)){
  const {default:site}=await import('./public/site-'+id+'.js')
  const {default:detail}=await import('./public/detail38-'+id+'.js')
  const airport=airports.find(a=>a.id===id)
  test(id+' physical runway reference and alternate surfaces match the flight grid',()=>{
    const {alignment:s}=detail.source
    assert.equal(s.runway,rwy)
    assert.equal(s.displacedM,offset)
    assert.equal(airport.rwy,rwy)
    assert.equal(detail.runways[0][0],rwy)
    assert.ok(Math.abs(airport.len-s.lengthM)<1)
    assert.ok(Math.abs(s.axisTrueDeg-s.referenceHeadingTrueDeg)<1)
    assert.ok(s.startDifferenceM<=15)
    assert.ok(Math.abs(site.lat-s.pavedEnd[0])<.00001)
    assert.ok(Math.abs(site.lon-s.pavedEnd[1])<.00001)
    assert.ok(Math.abs((site.ang*180/Math.PI+360)%360-s.axisTrueDeg)<.0001)
    for(const [name,x,z,u,v,w] of detail.runways){
      assert.ok(name&&len(u-x,v-z)>1800&&w>=40&&w<=80)
    }
    for(const path of [...detail.taxi,...detail.apron]){
      assert.ok(path.every(Number.isInteger))
      assert.ok(path.length>=4&&path.length%2===0)
    }
    assert.ok(detail.taxi.length>100&&detail.apron.length>=8)
  })
  test(id+' mapped polygons triangulate, preserve height provenance and stay off the landing strips',()=>{
    const {source,buildings}=detail
    assert.equal(id,detail.id)
    assert.equal(buildings.length,index.sites[id].count)
    assert.ok(buildings.length>=2000&&buildings.length<=4000)
    const seen=new Set()
    for(const [area,h,p,type,overlap,ms] of buildings){
      assert.ok(p.length>=6&&p.length%2===0&&p.every(Number.isInteger))
      assert.ok(area>=20&&Number.isFinite(h)&&h>=0&&h<200)
      assert.ok(type===0?h===0:(type===1||type===2)&&h>0)
      assert.ok([0,1].includes(overlap)&&[0,1].includes(ms))
      if(ms)assert.equal(id,'HYD')
      const key=p.join(',')
      assert.ok(!seen.has(key))
      seen.add(key)
      const ring=new Shape()
      let x=0,z=0
      for(let i=0;i<p.length;i+=2){
        x+=p[i];z+=p[i+1]
        if(i===0)ring.moveTo(p[i],p[i+1]);else ring.lineTo(p[i],p[i+1])
      }
      x/=p.length/2;z/=p.length/2
      assert.ok(source.complete.some(([left,back,right,front])=>x>=left&&x<right&&z>=back&&z<front))
      const g=new ShapeGeometry(ring)
      assert.ok(g.index.count>=3&&g.attributes.position.array.every(Number.isFinite))
      g.dispose()
      for(const [,x0,z0,x1,z1,w] of detail.runways){
        const dx=x1-x0,dz=z1-z0,t=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)/(dx**2+dz**2)))
        assert.ok(len(x-x0-t*dx,z-z0-t*dz)>=w/2+27.99)
      }
    }
    assert.equal(source.heightTags,buildings.filter(b=>b[3]===1).length)
    assert.equal(source.levelEstimates,buildings.filter(b=>b[3]===2).length)
    assert.equal(source.microsoft,buildings.filter(b=>b[5]===1).length)
    assert.ok(buildings.filter(b=>!b[4]).length>3000)
  })
}
test('Microsoft footprint distribution ships with the full permissive license',()=>{
 const terms=fs.readFileSync(new URL('./public/CDLA-Permissive-2.0.txt',import.meta.url),'utf-8')
 assert.ok(terms.includes('Community Data License Agreement')&&terms.length>2000)
})
test('Mapped approach views omit the demo gate and its collider while preserving traffic and gate tours',async()=>{
  for(const id of [...Object.keys(runs),'BOM']){
    const a=airports.find(a=>a.id===id)
    const geo={...await loadSite(a)}
    const mapped=id in runs
    geo.detail38=mapped?(await import('./public/detail38-'+id+'.js')).default:null
    const scene=new Scene(),colliders=[]
    const structures={roof:()=>-Infinity,add:(...args)=>colliders.push(args)}
    const gate=apron({a,geo,time:id==='ZRH'?'Night':'Dusk'},scene,()=>true,structures,()=>new CanvasTexture())
    assert.equal(Math.abs(gate.side),1,id)
    assert.equal(colliders.length,mapped?0:1,id)
    for(const tour of [false,true,false]){
      gate.update({x:0,z:170,h:20,t:1.25},tour)
      let visible=0
      scene.traverseVisible(o=>{if(o.isMesh)visible++})
      assert.equal(visible>0,!mapped||tour,id)
    }
  }
})
