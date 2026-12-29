import {test} from 'node:test'
import assert from 'node:assert/strict'
import {city38} from './public/scene38.js'

test('Compact roof paths agree with concave and courtyard meshes in either winding',()=>{
  const square=[[0,0],[10,0],[10,10],[0,10]]
  const samples=[
    [square,100],
    [square.slice(0,3),50],
    [[[0,0],[10,0],[3,3],[0,10]],30],
    [square,84,[[3,3],[7,3],[7,7],[3,7]]]
  ]
  for(const reversed of [false,true]) {
    const points=(ring,i)=>(reversed?[...ring].reverse():ring).flatMap(([x,z])=>[2000+30*i+x,z])
    const buildings=samples.map(([ring,area,hole],i)=>[
      area,12,points(ring,i),1,0,0,{id:i,holes:hole?[points(hole,i)]:[]}
    ])
    const contacts=[]
    const {mesh,records}=city38({id:'KTM',altitude:()=>0,detail38:{buildings}},
      ()=>true,{add:(...entry)=>contacts.push(entry)},()=>{})
    assert.equal(records.length,samples.length)
    const {position,normal}=mesh.attributes
    for(let i=0;i<samples.length;i++){
      assert.equal(contacts[i][6],buildings[i][2])
      assert.equal(contacts[i][8],buildings[i][6].holes)
      const [start,count]=mesh.userData.ranges42.subarray(8*i+6,8*i+8)
      let area=0
      for(let j=start;j<start+count;j+=3){
        const [a,b,c]=mesh.index.array.subarray(j,j+3)
        if(normal.getY(a)!==1)continue
        const dx=k=>position.getX(k)-position.getX(a),dz=k=>position.getZ(k)-position.getZ(a)
        const half=(dz(b)*dx(c)-dx(b)*dz(c))/2
        assert.ok(half>0)
        area+=half
      }
      assert.equal(area,samples[i][1])
    }
    mesh.dispose()
  }
})

test('A dense block retains the last roof and walls beyond the 16-bit index range',()=>{
  const buildings=Array.from({length:3400},(_,i)=>{
    const x=2000+i%60*12,z=Math.floor(i/60)*12
    return [100,12,[x,z,x+10,z,x+10,z+10,x,z+10],1]
  })
  const {mesh}=city38({id:'KTM',altitude:()=>0,detail38:{buildings}},
    ()=>true,{add(){}},()=>{})
  assert.equal(mesh.attributes.position.count,68000)
  assert.equal(mesh.index.array.at(-1),67999)
  assert.equal(mesh.index.count,3400*30)
  assert.equal(mesh.userData.ranges42.at(-2),3399*30)
  mesh.dispose()
})
