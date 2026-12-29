import test from 'node:test'
import assert from 'node:assert/strict'
import {blockData46,treeSites46} from './public/blocks46.js'
import {city38} from './public/scene38.js'
import {coverage45} from './public/coverage45.js'
import {frame45,tile45} from './public/tiles45.js'

const flat=()=>0
const square=(x,z,r)=>[x-r,z-r,x+r,z-r,x+r,z+r,x-r,z+r]
const crown=(x,z,width=8)=>[x,z,0,1,0,width,10,.51,0]
const row=(p,holes=[])=>[1500,12,p,true,{holes}]
const xPositions=layer=>[...layer.filter((_,i)=>i%9===0)]

test('Crown clearance follows exact roof and courtyard edges and retains samples in stable order',()=>{
 const buildings=[row(square(0,0,48),[square(0,0,17)]),row(square(-88,0,8))]
 const trees=[...crown(-110,0),...crown(-84,0),...crown(-52,0),...crown(0,0),
   ...crown(14,0),...crown(25,0),...crown(49,0),...crown(58,0)]
 const {trees:kept,plots}=blockData46(buildings,[],flat,null,trees)
 assert.deepEqual(xPositions(kept),[-110,0,58])
 assert.equal(plots.length,27)
 assert.equal(trees.length,72)
})

test('Crown clearance covers angled lanes, small tracks and bridges without erasing an entire block',()=>{
 const roads=[[8,[-90,-90,90,90],true],[3,[-150,110,150,110]]]
 const trees=[...crown(-90,25),...crown(-70,-76),...crown(10,10),...crown(31,110),
   ...crown(57,0),...crown(92,93),...crown(112,122)]
 const {trees:kept}=blockData46([],roads,flat,null,trees)
 assert.deepEqual(xPositions(kept),[-90,57,112])
})

test('The airport owns roads inside its survey, streamed tiles own packaged extensions and uncovered roads remain',()=>{
 const local={lat:17.384,lon:78.4564,ang:0,survey44:{inScope:(x,z)=>z===0}}
 const frame=frame45(local)
 function covered(x,z){
   const t=tile45(frame,x,z)
   return coverage45.has(t.x+'-'+t.y)
 }
 assert.ok(covered(0,100))
 assert.ok(!covered(100000,100))
 const roads=[[7,[-15,0,15,0]],[7,[-15,100,15,100]],[7,[99985,100,100015,100]]]
 const {roads:localWays}=blockData46([],roads,flat,null,[],local)
 assert.deepEqual(xPositions(localWays),[0,100000])
 assert.equal(localWays[1],0)
 const {roads:tileWays}=blockData46([],roads,flat,(x,z)=>local.survey44.inScope(x,z))
 assert.deepEqual(xPositions(tileWays),[0,100000])
 assert.equal(tileWays[1],100)
 assert.equal(roads.length,3)
})

test('An existing rooftop plant or pitched roof suppresses the optional extra unit and keeps the wall',()=>{
 const entries=[]
 for(let i=0;i<18;i++)entries.push([144,6,square(i*28,100,6),1,0,0,{id:String(i)}])
 const city=city38({id:'INN',detail38:{buildings:entries},altitude:()=>41},
    ()=>true,{add(){}},()=>{})
 try{
   const {records}=city
   assert.ok(city.mesh.userData.hippedRoofs>0)
   assert.ok(city.mesh.userData.detailTriangles>2*city.mesh.userData.hippedRoofs)
   assert.ok(records.some(r=>r[5]))
   const {plots}=blockData46(records,[],flat)
   assert.equal(plots.length/9,records.length+records.filter(r=>!r[5]).length)
   for(let i=0;i<plots.length;i+=9)assert.equal(plots[i+2],47)
 }finally{city.mesh.dispose()}
})

test('Missing tree imagery or invalid ground levels cannot introduce nonfinite instance matrices',()=>{
 assert.deepEqual(treeSites46({},null,flat),[])
 const field={width:1,height:1,data:[255,0,0,255]}
 const job={map46:{origin:[0,0],east:[.0001,0],north:[0,.0001]},corners:[0,0,60,0,60,60,0,60]}
 assert.ok(treeSites46(job,field,flat).length>0)
 assert.deepEqual(treeSites46(job,field,()=>NaN),[])
})
