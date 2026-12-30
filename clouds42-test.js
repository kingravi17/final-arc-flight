import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from './public/three.js'
import {cloudSlice42,cloudField42} from './public/clouds42.js'
import {daily} from './public/flight.js'
import {airportLight37} from './public/daylight37.js'

const forecast={...daily('2026-12-30'),time:'Day',vis:'Clear',wet:false}
function texture(width,height,paint){
 const data=new Uint8ClampedArray(width*height*4)
 paint({createImageData:()=>({data}),putImageData(){}},width,height)
 return new T.CanvasTexture({width,height,data})
}
function slice(sun,storm=false,seed=1129){
 const bytes=new Uint8ClampedArray(224*88*4)
 cloudSlice42(bytes,seed,0,storm,sun)
 return bytes
}
test('Cloud density is independent of sun angle and the facing edge receives more light',()=>{
 const left=slice([-1,0,0]),right=slice([1,0,0])
 assert.deepEqual(right,slice([1,0,0]))
 assert.notDeepEqual(right,slice([1,0,0],false,85))
 const wet=slice([1,0,0],true)
 let directional=0,count=0,dryMass=0,wetMass=0
 const slices=new Set()
 for(let k=0;k<left.length;k+=4){
    const i=k>>2
    const x=(i%224)%28,y=Math.floor(i/224)%22,z=Math.floor(i/28)%8+8*Math.floor(i/(224*22))
    assert.equal(left[k],right[k])
    if((x===0||x===27||y===0||y===21||z===0||z===31))assert.equal(left[k],0)
    dryMass+=left[k]
    wetMass+=wet[k]
    if(left[k]<50)continue
    slices.add(z)
    count++
    directional+=(left[k+1]-right[k+1])*Math.sign(13.5-x)
 }
 assert.ok(count>1100 && slices.size>18)
 assert.ok(directional/count>42)
 assert.ok(wetMass>dryMass)
})
test('Flight time moves the density field deterministically, preserving the mobile texture budget',()=>{
 const scene=new T.Scene()
 scene.fog=new T.FogExp2(0xc4cdd9,.00011)
 const banks=cloudField42(forecast,scene,texture)
 const {layers,update42}=banks.userData
 assert.equal(layers.length,3)
 assert.equal(scene.children[0],banks)
 assert.equal(new Set(banks.children.map(o=>o.geometry)).size,1)
 assert.ok(banks.children.every(o=>o.isMesh&&!o.isSprite&&o.scale.z>450))
 assert.ok(layers.every(m=>m.isShaderMaterial&&!m.depthWrite&&m.transparent&&m.map===m.uniforms.volume42.value))
 assert.ok(layers.reduce((n,m)=>n+m.map.image.data.length,0)<=384*160*4)
 const m=layers[0],u=m.uniforms
 assert.deepEqual(u.sun42.value.toArray(),airportLight37(forecast).direction)
 update42(2,1,false)
 const steps=u.steps42.value,two=u.phase42.value
 update42(30,.5,false)
 assert.ok(u.steps42.value<steps)
 assert.notEqual(u.phase42.value,two)
 m.opacity=.1
 update42(2,1,true)
 assert.equal(u.phase42.value,two)
 assert.ok(u.opacity42.value<.2&&u.steps42.value<steps)
})
test('Eroded fringes scatter light without brightening the core or changing the density under a moving sun',()=>{
  const bytes=new Uint8ClampedArray(224*88*4)
  for(let i=0;i<3;i++){
    cloudSlice42(bytes,1129,i,false,[1,0,0])
    const other=new Uint8ClampedArray(bytes.length)
    cloudSlice42(other,1129,i,false,[0,.6,-.8])
    let fringe=0,bulk=0,soft=0,dark=0,lighting=0
    for(let k=0;k<bytes.length;k+=4){
      // Reused arrays must not keep wisps from a previous volume.
      assert.equal(bytes[k],other[k])
      assert.equal(bytes[k+2],other[k+2])
      // A transparent texel would clear RGB in the browser's 2D canvas.
      assert.equal(bytes[k+3],k<224*4||k>=bytes.length-224*4?0:255)
      const opacity=bytes[k]
      if(opacity>6&&opacity<47){fringe++;soft+=bytes[k+1]}
      if(opacity>150){bulk++;dark+=bytes[k+1]}
      if(opacity>6&&Math.abs(bytes[k+1]-other[k+1])>30)lighting++
    }
    assert.ok(fringe>500&&bulk>850&&lighting>800)
    assert.ok(soft/fringe-dark/bulk>41)
  }
})

test('Turbulence wraps continuously and adds no view rays or texture fetches on phones',()=>{
  const g=cloudField42(forecast,new T.Scene(),texture)
  g.userData.update42(10,.5)
  for(const m of g.userData.layers){
    const bytes=m.map.image.data
    assert.equal(m.map.wrapS,T.RepeatWrapping)
    assert.equal(m.map.wrapT,T.RepeatWrapping)
    assert.equal(m.uniforms.steps42.value,5)
    assert.equal((m.fragmentShader.match(/texture2D\(/g)||[]).length,3)
    assert.equal((m.fragmentShader.match(/texture\(density52,/g)||[]).length,1)
    const field=m.uniforms.density52.value
    assert.ok(field.isData3DTexture)
    assert.equal(field.minFilter,T.LinearFilter)
    assert.equal(field.magFilter,T.LinearFilter)
    const {width,height,depth,data}=field.image
    assert.deepEqual([width,height,depth],[28,22,32])
    // Verify the two channels at every voxel centre, including slice
    // boundaries where interpolating the old atlas could leak into a neighbour.
    for(let z=0;z<depth;z++)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const dst=2*(x+width*(y+height*z))
      const src=4*(x+width*(z%8)+224*(y+height*Math.floor(z/8)))
      assert.equal(data[dst],bytes[src])
      assert.equal(data[dst+1],bytes[src+1])
    }
    assert.equal((m.fragmentShader.match(/for\(/g)||[]).length,1)
    let seam=0
    for(let y=0;y<88;y++){
      const k=4*y*224+2
      seam+=Math.abs(bytes[k]-bytes[k+223*4])
    }
    assert.ok(seam/88<18)
    for(let x=0;x<224;x++)
      assert.equal(bytes[4*(224+x)+2],bytes[4*(86*224+x)+2])
  }
})

test('Storm lighting, low cloud base, carrier wind and streamed cruise use the same three volumes',()=>{
 const build=c=>cloudField42(c,new T.Scene(),texture)
 const storm=build({...forecast,carrier:true,vis:'Storm',time:'Night'})
 const high=build({...forecast,sector:1})
 const mean=g=>g.children.reduce((a,b)=>a+b.position.y,0)/g.children.length
 assert.ok(mean(high)>mean(storm)*1.7)
 assert.equal(high.children.length,88)
 assert.equal(storm.children.length,38)
 storm.userData.update42(4,1,false,.35)
 const {layers}=storm.userData
 for(const m of layers){
   assert.equal(m.uniforms.storm42.value,1)
   assert.equal(m.uniforms.flash42.value,.35)
 }
})
