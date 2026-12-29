import test from 'node:test'
import ports from './public/ports.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {frame45,tile45,decode45,boundsTile45} from './public/tiles45.js'
import {blockData46} from './public/blocks46.js'
import {floor45} from './public/streetMesh45.js'
import {surface45} from './public/lattice45.js'
import {loadSite} from './public/geography.js'
import {metro45} from './public/metro45.js'
import {offsets45} from './public/metroOffsets45.js'

test('road edges and centres clear the painted ground across the 36 starting districts',async()=>{
  const document=globalThis.document,fetch=globalThis.fetch
  let total=0
  try{
    globalThis.document={}
    globalThis.fetch=async url=>{
      assert.match(url.href,/\/(twin44-[A-Z]{3}\.json|elevation46-[A-Z]{3}\.bin)$/)
      return new Response(readFileSync(url))
    }
    for(const a of ports){
      const m=await loadSite(a),ctr=metro45(m),[dx,dz]=offsets45[a.id]
      const frame=frame45(m),{x:tx,y:ty}=tile45(frame,ctr.x+dx,ctr.z+dz-640)
      const path=new URL('./public/v45-'+tx+'-'+ty+'.bin',import.meta.url)
      const data=decode45(gunzipSync(readFileSync(path)),frame,tx,ty)
      const grid=surface45(m,boundsTile45(frame,tx,ty),true)
      const height=(x,z)=>floor45(grid,x,z)
      const {roads,crossSlope}=blockData46([],data.roads,height)
      for(let i=0;i<roads.length;i+=9){
        const [x,z,y,c,s,d,w,g,bridge]=roads.subarray(i,i+9)
        if(bridge)continue
        total++
        for(const along of [-.5,-.25,0,.25,.5])for(const side of [-.5,0,.5]){
          const t=d*along,k=w*side
          const soil=height(x+c*t+s*k,z+s*t-c*k)
          const road=y+t*g+k*crossSlope[i/9]
          // Rendered paint sits 9 cm above the soil and the road surface
          // is 24 cm above the local plane. Its skirts reach 7 m below.
          if(!(road+.24>soil+.09&&road-7<soil))
            assert.fail(a.id+' road '+i/9+' terrain difference '+(road-soil))
        }
      }
    }
    assert.equal(ports.length,36)
    assert.ok(total>90000)
  }finally{
    globalThis.fetch=fetch
    if(document===undefined)delete globalThis.document
    else globalThis.document=document
  }
})
