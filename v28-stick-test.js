import test from 'node:test'
import assert from 'node:assert/strict'
import {cleanStick28, fitStick28, stickDead28} from './public/stick28.js'
import {stickResponse,tuneAxis} from './public/academy20.js'

test('Thumb settings default safely, clamp out-of-range numbers and reject strings',()=>{
  const original={side:'left',size:100,lift:0,inset:0,dead:7}
  assert.deepEqual(cleanStick28(null),original)
  assert.deepEqual(cleanStick28({side:'script',size:NaN,lift:'80%',inset:Infinity}),original)
  assert.deepEqual(cleanStick28({side:'right',size:240,lift:-20,inset:115,dead:31}),
    {side:'right',size:135,lift:0,inset:100,dead:22})
  assert.equal(stickDead28(),.07)
})

test('User dead zones leave the full flight envelope and sensitivity curves intact',()=>{
  for(const dead of [0,.07,.11,.22])for(const feel of ['standard','direct','fine'])for(const percent of [50,100,150]){
    let prev=0
    for(let i=0;i<=130;i++){
      const x=i/100
      const output=tuneAxis(stickResponse(x,feel,dead),percent)
      if(x<=dead)assert.equal(output,0)
      else assert.ok(output>0)
      assert.ok(output>=prev)
      assert.ok(tuneAxis(stickResponse(-x,feel,dead),percent)===-output)
      if(x>=1)assert.ok(Math.abs(output-1)<1e-12)
      prev=output
    }
  }
})

test('Small phone positioning protects the carrier rudder row, HUD and pilot space',()=>{
  const layouts=[
    [{w:320,h:540},{x:8,y:430,width:92},[{x:111,y:486,width:140,height:44}]],
    [{w:480,h:280},{x:8,y:179,width:92},[{x:8,y:132,width:140,height:44},{x:8,y:56,width:464,height:70}]],
    [{w:568,h:320},{x:8,y:219,width:92},[{x:8,y:135,width:140,height:44}]],
    [{w:844,h:390},{x:8,y:278,width:103},[{x:284,y:222,width:287,height:154}]]
  ]
  for(const [box,base,blocks] of layouts)for(const cockpit of [true,false]){
    for(const size of [75,100,115,135])for(const inset of [0,10,66,100])for(const lift of [0,50,100]){
      const pref=cleanStick28({size,inset,lift})
      const a=fitStick28(pref,{...box,cockpit,naval:true},base,blocks)
      assert.ok(a.x>=base.x && a.x+a.width<box.w/2)
      assert.ok(a.width>=67.9 && a.y>=0 && a.y+a.width<=box.h)
      if(cockpit&&box.w<=box.h)assert.ok(a.y>=base.y)
      for(const b of blocks)assert.ok(a.x+a.width<=b.x||a.x>=b.x+b.width||a.y+a.width<=b.y||a.y>=b.y+b.height)
    }
  }
})

test('A custom layout moves horizontally and vertically on wide displays',()=>{
  const base={x:20,y:580,width:150},box={w:1340,h:760}
  const a=fitStick28(cleanStick28({inset:65,lift:60,size:80}),box,base,[])
  assert.ok(a.x>base.x+100 && a.y<base.y-70)
  assert.equal(a.width,120)
})
