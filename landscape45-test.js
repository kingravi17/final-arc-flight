import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import ports from './public/ports.js'
import {mappedLots45} from './public/landscape.js'
import {registration44} from './public/twin44.js'
import {frame45,tile45,boundsTile45} from './public/tiles45.js'
import {coverage45} from './public/coverage45.js'

test('Rotated synthetic wings crossing the registered airport boundary are excluded',()=>{
 const angle=.32,cos=Math.cos(angle),sin=Math.sin(angle)
 const geo={survey44:{registration:{x:34,z:-5,cos,sin}},twin44:{source:{extent:[-120,-220,120,220]}}}
 const overlaps=mappedLots45({geo},false)
 function local(x,z){return [(x-34)*cos-(z+5)*sin,(x-34)*sin+(z+5)*cos]}
 assert.equal(overlaps(...local(125,0),16,6,angle),true)
 assert.equal(overlaps(...local(125,0),16,6,angle+Math.PI/2),false)
 assert.equal(overlaps(...local(125,225),22,2,angle+Math.PI/4),true)
 assert.equal(overlaps(...local(125,225),22,2,angle-Math.PI/4),false)
 assert.equal(mappedLots45({geo:{}}),null)
})

test('Packaged districts reserve full lots at all airports, without suppressing uncovered fallback blocks',()=>{
 let packed=0,airport=0,fallback=0
 for(const a of ports){
   const {source}=JSON.parse(readFileSync(new URL('./public/twin44-'+a.id+'.json',import.meta.url)))
   const [lat,lon,ang]=source.origin
   const [l,b,r,t]=source.extent
   const reg=registration44(source)
   const geo={lat,lon,ang,twin44:{source},survey44:{registration:reg}}
   const frame=frame45(geo),mask=mappedLots45({geo,online45:true},true)
   const noWorker=mappedLots45({geo},false),tour=mappedLots45({geo,camera44:{}},true)
   for(let x=-7131;x<7500;x+=609)for(let z=-7302;z<14400;z+=704){
      const u=reg?reg.x+x*reg.cos+z*reg.sin:x,v=reg?reg.z-x*reg.sin+z*reg.cos:z
      const inScope=l<=u&&u<r&&b<=v&&v<t
      const {x:i,y:j}=tile45(frame,x,z)
      const has=coverage45.has(i+'-'+j)
      // Avoid points exactly on a tile edge, rounded to centimetres by the renderer.
      const p=boundsTile45(frame,i,j)
      const dx=(x-p[0])*frame.cos+(z-p[1])*frame.sin,dz=(x-p[0])*frame.sin-(z-p[1])*frame.cos
      if(Math.min(dx,dz,Math.hypot(p[0]-p[2],p[1]-p[3])-dx,Math.hypot(p[2]-p[4],p[3]-p[5])-dz)<.1)continue
      const at=a.id+' '+x+' '+z
      assert.equal(mask(x,z,.001,.001),has||inScope,at)
      assert.equal(noWorker(x,z,.001,.001),inScope,at)
      assert.equal(tour(x,z,.001,.001),inScope,at)
      if(inScope)airport++
      else if(has)packed++
      else fallback++
   }
 }
 assert.ok(airport>1000&&packed>2000&&fallback>10000)
})
