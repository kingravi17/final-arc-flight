import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {shadowSampler47,groundShadow47} from './public/shadow47.js'
import {frame45,boundsTile45,decode45} from './public/tiles45.js'
import {applyHeights46} from './public/heights46.js'
import hyd from './public/site-HYD.js'

const corners=[0,128,128,128,128,0,0,0]
const box=(x,z,w,d)=>[x,z,x,z+d,x+w,z+d,x+w,z]
const block=(h,p=box(24,20,10,12),meta={})=>[120,h,p,1,0,0,meta]
const light={size:512,shadowX:1,shadowZ:0}
const cast=(rows,options=light,trees=[])=>shadowSampler47(rows,trees,options,corners)

test('Swept silhouettes follow solar direction and stay attached to narrow towers',()=>{
  const rows=[block(35)]
  const east=cast(rows),west=cast(rows,{...light,shadowX:-1})
  for(let x=24;x<69;x++)assert.equal(east(x+.5,26),1)
  assert.equal(east(70,26),0)
  assert.equal(west(10,26),1)
  assert.equal(west(50,26),0)
  const raised=cast([block(40,undefined,{base:15})])
  assert.equal(raised(30,26),0)
  assert.equal(raised(40,26),1)
  assert.equal(raised(73,26),1)
  assert.equal(raised(75,26),0)
  assert.equal(east(-50,40),0)
  assert.equal(east(NaN,42),0)
})

test('An inner courtyard receives shade on the correct side regardless of ring winding',()=>{
  const p=box(10,10,70,68),hole=box(20,20,50,40)
  const flip=q=>{const r=[];for(let i=q.length-2;i>=0;i-=2)r.push(q[i],q[i+1]);return r}
  for(const shell of [p,flip(p)])for(const interior of [hole,flip(hole)]){
    const rows=[block(15,shell,{holes:[interior]})]
    const east=cast(rows),west=cast(rows,{...light,shadowX:-1})
    assert.equal(east(25,40),1)
    assert.equal(east(50,40),0)
    assert.equal(east(65,40),0)
    assert.equal(west(25,40),0)
    assert.equal(west(65,40),1)
  }
  const concave=[10,10,10,70,50,70,50,55,24,55,24,20,40,20,40,10]
  const s=cast([block(10,concave)])
  assert.equal(s(31,37),1)
  assert.equal(s(40,37),0)
  assert.equal(s(40,62),1)
})

test('Rotated tiles, tree crowns, trunk shadows and absent light inputs are bounded',()=>{
  const trees=new Float32Array([20,80,9,1,0,8,20,.5,0])
  const s=cast([],light,trees)
  assert.ok(s(20,80)>.5)
  assert.ok(s(27,80)>.2)
  assert.ok(s(34,80)>.6&&s(34,80)<.8)
  assert.equal(s(34,90),0)
  assert.equal(cast([],{...light,night:true},trees)(34,80),0)
  const roof=[block(25)]
  const rotated=shadowSampler47(roof,[],light,[0,0,0,128,128,128,128,0])
  assert.equal(rotated(52,27),1)
  assert.equal(cast(roof,{size:256})(52,27),0)
  assert.equal(cast(roof,{size:256,shadowX:NaN,shadowZ:Infinity})(52,27),0)
  assert.equal(shadowSampler47(roof,[],light,[])(25,27),0)
})

test('The road mask and ground use the same shadows without double-darkening or losing alpha',()=>{
  function pixels(rows,settings={},opaque=false){
    const data=new Uint8ClampedArray(512*512*4)
    if(opaque)data.fill(255)
    const g={getImageData:()=>({data}),putImageData:img=>assert.strictEqual(img.data,data)}
    const options={...light,...settings},trees=[]
    const shade=shadowSampler47(rows,trees,options,corners)
    groundShadow47(g,rows,trees,options,corners)
    return (x,z)=>{
      const p=4*(Math.floor(x*4)+Math.floor((128-z)*4)*512)
      return [shade(x,z),...data.slice(p,p+4)]
    }
  }
  const row=block(32),day=pixels([row]),duplicate=pixels([row,row])
  const night=pixels([row],{night:true}),dusk=pixels([row],{dusk:true}),photo=pixels([row],{ortho46:{}})
  assert.deepEqual(day(52,26),duplicate(52,26))
  assert.equal(day(52,26)[0],1)
  assert.ok(day(52,26)[4]>120)
  assert.ok(dusk(52,26)[4]>100)
  assert.ok(photo(52,26)[4]<day(52,26)[4])
  assert.equal(night(52,26)[4],0)
  assert.ok(night(24,26)[4]>60)
  assert.equal(day(70,26)[4],0)
  const lit=pixels([row],{},true)
  assert.equal(lit(52,26)[4],255)
  assert.ok(lit(52,26)[1]<150)
  assert.equal(lit(70,26)[1],255)
})

test('Dense Hyderabad road samples span sunlight and shade at phone and desktop resolutions',()=>{
  const frame=frame45(hyd),x=11761,y=7388,key=x+'-'+y
  const data=decode45(gunzipSync(readFileSync('public/v45-'+key+'.bin')),frame,x,y)
  const heights=JSON.parse(readFileSync('public/height46-HYD.json','utf8'))
  applyHeights46(data,heights.tiles,key)
  const bounds=boundsTile45(frame,x,y)
  for(const phone of [true,false]){
    const rows=data.buildings.slice(0,phone?1550:3700)
    const sample=shadowSampler47(rows,[],{phone,size:phone?768:1536,shadowX:-1.14,shadowZ:1.33},bounds)
    let shaded=0,lit=0
    for(const [,p] of data.roads)for(let i=2;i<p.length;i+=2){
      const shade=sample((p[i-2]+p[i])*.5,(p[i-1]+p[i+1])*.5)
      assert.ok(shade>=0&&shade<=1)
      if(shade>.6)shaded++
      if(shade<.2)lit++
    }
    assert.ok(shaded>30&&lit>30)
  }
})
