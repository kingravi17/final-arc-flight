import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {drawLinks48,junctions48} from './public/linkRoads48.js'
import {groundShadow47} from './public/shadow47.js'
import {boundsTile45,decode45,frame45} from './public/tiles45.js'
import hyd from './public/site-HYD.js'

function blank(n){return {width:n,height:n,data:new Uint8ClampedArray(n*n*4)}}
function sample(img,x,y){
  const p=(Math.floor(x)+Math.floor(y)*img.width)*4
  return Array.from(img.data.subarray(p,p+4))
}
function paint(rows,opt={},mpp=1,trees=[],ortho=false){
  const im=blank(128)
  drawLinks48(im,{mpp,matrix:[1/mpp,0,0,-1/mpp,0,128]},rows,trees,{seed:76,...opt},ortho)
  return im
}
function bright(image){
  let total=0
  for(let j=0;j<image.data.length;j+=4)if(image.data[j]>122&&image.data[j+3]>110)total++
  return total
}
test('Only shared ground vertices with distinct branches qualify as junctions',()=>{
  const through=[9,[0,64,64,64,128,64]],branch=[6,[64,0,64,64]]
  const unconnected=[8,[64,12,64,108]]
  const opposite=[6,[64,64,64,0]]
  const turn=[6,[64,64,86,85]]
  const rows=[through,branch,opposite,turn]
  const before=JSON.stringify(rows)
  assert.equal(junctions48([through,unconnected]).size,0)
  assert.equal(junctions48([through,[6,branch[1],true]]).size,0)
  assert.equal(junctions48([branch,opposite,turn]).size,0)
  const nodes=Array.from(junctions48(rows).values())
  assert.equal(nodes.length,1)
  assert.equal(nodes[0].count,4)
  assert.equal(nodes[0].w,9)
  assert.equal(JSON.stringify(rows),before)
})

test('Local roads stay continuous at 4 m per pixel, while track, asphalt, verge and bridge stay distinct',()=>{
  const paths=[[3,[12,32,498,32]],[6,[12,128,498,128]],[13,[12,256,498,256]]]
  const image=paint(paths,{phone:true},4)
  for(const y of [119,95,63])for(let x=6;x<123;x++)assert.ok(sample(image,x,y)[3]>111)
  assert.ok(sample(image,60,119)[0]>sample(image,60,95)[0])
  assert.ok(sample(image,60,61)[3]>10)
  assert.equal(sample(image,60,52)[3],0)
  const road=[15,[0,64,128,64]],bridge=[6,[64,0,64,128],true]
  const elevated=paint([road,bridge]),reverse=paint([bridge,road])
  const p=sample(elevated,63,63),q=sample(reverse,63,63)
  assert.ok(Math.abs(p[0]-q[0])<6)
  assert.notDeepEqual(sample(paint([road]),63,63),p)
  // True aerial photography shows through a lighter overlay.
  assert.ok(sample(paint([road],{},1,[],true),32,64)[3]<sample(paint([road]),32,64)[3])
})

test('An arterial uses stable side lighting at dusk and night, while dirt tracks stay unlit',()=>{
  const road=[[11,[0,256,512,256]]],low=[[3,road[0][1]]]
  const day=paint(road,{},4),dusk=paint(road,{dusk:true},4),night=paint(road,{night:true},4)
  assert.deepEqual(night.data,paint(road,{night:true},4).data)
  assert.ok(bright(night)>4)
  assert.ok(bright(paint(low,{night:true},4))===0)
  assert.ok(sample(day,60,63)[0]>sample(night,60,63)[0])
  assert.notDeepEqual(day.data,dusk.data)
  assert.notDeepEqual(night.data,dusk.data)
  assert.equal(sample(night,60,20)[3],0)
})

test('Road hierarchy remains legible after averaging a 4 by 4 mip footprint',()=>{
  const image=paint([[3,[0,320,512,320]],[6,[0,192,512,192]],[13,[0,80,512,80]]],{phone:true},4)
  // Composite each source texel on pale soil before filtering so the test
  // accounts for both alpha and colour, including narrow verges.
  const contrast=(x,y)=>{
    let total=0
    for(let j=y-2;j<y+2;j++)for(let i=x;i<x+4;i++){
      const [r,g,b,a]=sample(image,i,j)
      total+=(180-r*.21-g*.72-b*.07)*a/255
    }
    return total/16
  }
  for(let x=4;x<120;x+=4){
    const track=contrast(x,48),street=contrast(x,80),arterial=contrast(x,108)
    assert.ok(track>4&&street>track&&arterial>street)
  }
})

test('Real crown pivots stay fixed as sunlit edges change sides and roads remain visible',()=>{
  const trees=new Float32Array([64,64,0,0,1,20,28,.5,0])
  const west=paint([],{shadowX:1},1,trees)
  const east=paint([],{shadowX:-1},1,trees)
  assert.ok(sample(west,57,64)[1]>sample(east,57,64)[1])
  assert.ok(sample(west,70,64)[1]<sample(east,70,64)[1])
  assert.equal(sample(west,40,64)[3],0)
  assert.ok(sample(west,64,64)[3]>190)
  const path=[[9,[0,64,128,64]]]
  const crossed=paint(path,{},1,trees)
  assert.ok(Math.abs(sample(crossed,64,64)[1]-sample(paint(path),64,64)[1])<6)
})

test('The existing ground shadow pass still darkens the road deck in sunlight',()=>{
  const im=paint([[11,[12,64,116,64]]])
  const ring=[12,53,12,74,30,74,30,53]
  const ctx={getImageData:()=>im,putImageData:()=>{}}
  const initial=sample(im,49,63)[0]
  groundShadow47(ctx,[[378,40,ring]],[],{size:128,shadowX:1,shadowZ:0},[0,128,128,128,128,0,0,0])
  assert.ok(sample(im,49,63)[0]<initial*.75)
  assert.ok(sample(im,102,63)[0]>sample(im,49,63)[0])
})

test('Hyderabad retains its real network in low-resolution daylight and low-light rasters',()=>{
  const frame=frame45(hyd),x=11761,y=7388
  const rows=decode45(gunzipSync(readFileSync('public/v45-11761-7388.bin')),frame,x,y).roads
  const [l,z,r,t,,,a,b]=boundsTile45(frame,x,y)
  const n=512,det=(r-l)*(b-z)-(t-z)*(a-l),k=n/det
  const map={mpp:Math.sqrt(Math.abs(det))/n,
    matrix:[(b-z)*k,(z-t)*k,(l-a)*k,(r-l)*k,(a*z-b*l)*k,(l*t-r*z)*k]}
  assert.ok(rows.length>500)
  assert.ok(junctions48(rows).size>100)
  for(const options of [{},{dusk:true},{night:true}]){
    const img=blank(n)
    drawLinks48(img,map,rows,[],{...options,seed:3000,phone:true})
    let count=0
    for(let j=3;j<img.data.length;j+=4)if(img.data[j]>120)count++
    assert.ok(count>8000&&count<n*n*.7)
    if(options.night)assert.ok(bright(img)>90)
  }
})
