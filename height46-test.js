import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {centres45,metro45} from './public/metro45.js'
import {coverage45,snapshot45} from './public/coverage45.js'
import {bake45} from './public/streetMesh45.js'
import {surface45} from './public/lattice45.js'
import {frame45,decode45,boundsTile45} from './public/tiles45.js'
import {registration44} from './public/twin44.js'
import {loadHeights46,applyHeights46} from './public/heights46.js'
const bytes=file=>readFileSync(new URL('./public/'+file,import.meta.url))
const read=file=>JSON.parse(bytes(file))

test('Height sources and city images agree with the actual runway registration',async()=>{
  for(const [id,[lat,lon]] of Object.entries(centres45)){
    const {default:site}=await import('./public/site-'+id+'.js')
    const registration=registration44(read('twin44-'+id+'.json').source)
    const m={...site,survey44:{registration}},f=frame45(m),p=metro45(m)
    const e=(lon-f.lon)*f.east,n=(lat-f.lat)*111319.4908
    assert.ok(Math.hypot(e*f.cos-n*f.sin-f.dx-p.x,e*f.sin+n*f.cos-f.dz-p.z)<.01,id+' east/north')
  }
})

test('City height sidecars use ordered, bounded indices and preserve distinct source classes',()=>{
  let osm=0,municipal=0,estimated=0
  for(const id of Object.keys(centres45)){
    const item=read('height46-'+id+'.json')
    assert.equal(item.id,id)
    assert.equal(item.v,1)
    assert.equal(item.snapshot,snapshot45)
    for(const [key,rows] of Object.entries(item.tiles)){
      assert.ok(coverage45.has(key))
      assert.equal(rows.length%3,0)
      let prev=-1
      for(let j=0;j<rows.length;j+=3){
        const index=rows[j],dm=rows[j+1],source=rows[j+2]
        assert.ok(Number.isInteger(index)&&index>prev&&index<40000)
        assert.ok(Number.isInteger(dm)&&dm>=25&&dm<=9000)
        assert.ok([1,2,3,4].includes(source))
        if(source===1)osm++
        if(source===2)municipal++
        if(source===3){estimated++;assert.ok(dm<1000)}
        prev=index
      }
    }
  }
  assert.ok(osm>10000&&municipal>0&&estimated>30000)
})

test('HYD modeled heights affect only eligible 5 m placeholders, with explicit mapped heights kept',async()=>{
  const {default:site}=await import('./public/site-HYD.js')
  const f=frame45({...site,survey44:{registration:registration44(read('twin44-HYD.json').source)}})
  const {tiles}=read('height46-HYD.json')
  let count=0,measured=0
  for(const [key,rows] of Object.entries(tiles)){
    const [x,y]=key.split('-').map(Number)
    const data=decode45(gunzipSync(bytes('v45-'+key+'.bin')),f,x,y)
    const before=data.buildings.map(row=>row[1])
    assert.equal(applyHeights46(data,tiles,key),rows.length/3)
    for(const [index,row] of data.buildings.entries()){
      if(row[6].heightSource46===3){
        assert.ok(before[index]===0||before[index]===5)
        count++
      }else if(row[6].heightSource46===1)measured++
      else assert.equal(row[1],before[index])
    }
  }
  assert.ok(count>10000&&measured>0)
})

test('Corrupt, unavailable and stale height maps fail closed without moving a roof',async()=>{
  const data={buildings:[[192,32,null,0,0,0,{stream45:true,base:0}]]}
  for(const row of [[0,54,3],[0,4,1],[0,10000,1],[1,150,2],[-1,220,1],[0,200,9],[0,200],['0',400,1]])
    assert.equal(applyHeights46(data,{x:row},'x'),0)
  assert.equal(data.buildings[0][1],32)
  assert.equal(await loadHeights46('../'),null)
  const old=globalThis.fetch
  try{
    globalThis.fetch=async()=>new Response(JSON.stringify({id:'JFK',v:1,snapshot:'older',tiles:{x:[0,20,1]}}))
    assert.equal(await loadHeights46('JFK'),null)
    globalThis.fetch=async()=>{throw Error('offline')}
    assert.equal(await loadHeights46('HYD'),null)
  }finally{globalThis.fetch=old}
})


test('Hyderabad phone mesh and obstacle index use the same refined roof elevations',async()=>{
  const {default:site}=await import('./public/site-HYD.js')
  const frame=frame45({...site,survey44:{registration:registration44(read('twin44-HYD.json').source)}})
  const {tiles}=read('height46-HYD.json')
  const [key,rows]=Object.entries(tiles).sort((a,b)=>b[1].length-a[1].length)[0]
  const [tx,ty]=key.split('-').map(Number)
  const corners=boundsTile45(frame,tx,ty),grid=surface45({altitude:()=>0},corners,true)
  const buffer=gunzipSync(bytes('v45-'+key+'.bin'))
  const payload={tx,ty,key,frame,corners,grid,id:'HYD',phone:true,near:true,
    heights46:tiles,fx:(corners[0]+corners[4])/2,fz:(corners[1]+corners[5])/2,
    runways:[['09R',0,0,0,4260,60]],strip:[-100,-150,100,-150,100,4400,-100,4400],options:{outer:true}}
  const batch=bake45(payload,buffer)
  assert.equal(batch.updates,rows.length/3)
  const original=decode45(buffer,frame,tx,ty)
  const targets=new Map()
  for(let j=0;j<rows.length;j+=3){
    const p=original.buildings[rows[j]][2]
    targets.set(p.join(','),rows[j+1]/10)
  }
  const vertexY=new Set()
  for(let i=1;i<batch.geometry.vertices.length;i+=3)vertexY.add(Math.round(batch.geometry.vertices[i]*10))
  let checked=0
  for(const [,,,,h,,p] of batch.obstacles){
    const target=targets.get(p.join(','))
    if(target==null)continue
    assert.ok(Math.abs(target-h)<1e-3)
    assert.ok(vertexY.has(Math.round(h*10)))
    checked++
  }
  assert.ok(checked>250,checked+' matched refined roofs')
})
