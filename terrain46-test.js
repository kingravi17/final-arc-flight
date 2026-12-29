import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {cityTerrain46,terrainInfo46} from './public/cityTerrain46.js'
import {extendSurvey,fringeGrid,relief46} from './public/diversion34.js'
import {daily,start,step} from './public/flight.js'
import {loadSite} from './public/geography.js'
import {low46} from './public/low46.js'
import {centres45,metro45} from './public/metro45.js'
import ports from './public/ports.js'

const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)
const local=url=>{
  assert.match(url.href,/\/(twin44-[A-Z]{3}\.json|elevation46-[A-Z]{3}\.bin)$/)
  return new Response(readFileSync(url))
}

test('North-up grid rotates with the runway, blends out and preserves the airport and sea',()=>{
  const [lat,lon]=centres45.HYD
  const m={id:'HYD',lat,lon:lon-.16,ang:Math.PI/2}
  const {x,z}=metro45(m),scale=111319.4908/111320
  const grid=new Int16Array(161*161)
  for(let i=0;i<grid.length;i++)grid[i]=i%161+3*Math.floor(i/161)
  const sample=relief46(m,grid)
  near(sample(x,z,0,-500),320-500)
  near(sample(x+96*scale,z,0,-500),323-500)
  near(sample(x,z+96*scale,0,-500),321-500)
  near(sample(x,z+48*scale,0,-500),320.5-500)
  grid.fill(100)
  near(sample(x,z+6500*scale,200,0),100)
  near(sample(x,z+7090*scale,200,0),150)
  near(sample(x,z+7680*scale,200,0),200)
  const a={len:3000,hdg:90,elev:800,type:'coast'}
  const altitude=(x,z)=>x*.005+z*.01
  grid.fill(0)
  const site=extendSurvey(a,altitude,()=>3,sample)
  for(let z=-7680;z<=7680;z+=320)
    for(let x=-7680;x<=7680;x+=320){
      assert.equal(site.altitude(x,z),altitude(x,z))
      assert.equal(site.ground(x,z),3)
    }
  near(site.altitude(x,z),-a.elev*.3048)
  assert.equal(site.ground(x,z),7)
  assert.equal(relief46(m,null),null)
})

test('Unknown, missing, truncated and corrupt terrain fall back safely',async()=>{
  const saved=globalThis.fetch
  try{
    globalThis.fetch=async()=>{throw Error('offline')}
    assert.equal(await cityTerrain46('HYD'),null)
    globalThis.fetch=async()=>new Response(new Uint8Array(32))
    assert.equal(await cityTerrain46('HYD'),null)
    globalThis.fetch=async()=>new Response(new Uint8Array(51842))
    assert.equal(await cityTerrain46('HYD'),null)
    assert.equal(await cityTerrain46('../'),null)
  }finally{globalThis.fetch=saved}
})

test('36 registered city passes clear terrain, follow mesh triangles and can cross below runway datum',async()=>{
  const oldDocument=globalThis.document,saved=globalThis.fetch
  const base={...daily('2026-12-26'),city45:true,practice:true,cityPass46:true,
              offset:0,cross:0,head:0,gust:0,wet:false,aircraft:0}
  let registered=0,outside=0,negative=0
  try{
    // Stage the same local responses as the browser, including its runway registration.
    globalThis.document={}
    globalThis.fetch=async url=>local(url)
    for(const a of ports){
      const m=await loadSite(a)
      const info=terrainInfo46[a.id]
      assert.ok(m.twin44 && m.cityTerrain46,a.id+' missing survey')
      assert.deepEqual(centres45[a.id],[info.lat,info.lon])
      const centre=metro45(m)
      if(m.survey44.registration)registered++
      const c={...base,a,geo:m}
      const f=start(c),z=f.z,controls={x:0,y:0,gear:0,flaps:0,throttle:f.power}
      assert.ok(f.clearance>=low46[a.id]-.01,a.id+' initial clearance')
      assert.ok(Number.isFinite(f.h))
      const d=Math.max(Math.abs(centre.x),Math.abs(centre.z))
      if(d>10500){
        outside++
        // The central sample is resampled through the triangular 192 m grid.
        near(m.altitude(centre.x,centre.z)+a.elev*.3048,info.centre,20)
        const r=fringeGrid(c)
        assert.ok(r.advance(f)>0)
        const i=Math.floor(f.x/192),j=Math.floor(f.z/192)
        const vertex=(i,j)=>{
          const key=n=>((n%117)+117)%117
          const p=3*(key(i)+117*key(j))
          near(r.positions[p],i*192)
          near(r.positions[p+2],-j*192)
          return r.positions[p+1]
        }
        const b=vertex(i+1,j),e=vertex(i,j+1)
        near(m.altitude((i+.2)*192,(j+.3)*192),.5*vertex(i,j)+.2*b+.3*e,.001)
        near(m.altitude((i+.7)*192,(j+.8)*192),.5*vertex(i+1,j+1)+.2*b+.3*e,.001)
      }
      if(a.id==='HYD'){
        const below=start(c)
        below.h=-37
        for(let i=0;i<180;i++)step(below,c,controls,1/60)
        assert.ok(!below.done&&!below.crash && below.h<0 && below.clearance>30)
        negative++
      }
      let min=Infinity
      for(let i=0;i<1800&&f.z-z<=1900&&!f.done;i++){
        min=Math.min(min,f.h-m.altitude(f.x,f.z))
        step(f,c,controls,1/60)
      }
      assert.ok(!f.crash&&!f.done && f.z-z>1900,a.id+' pass ended early '+f.crash)
      assert.ok(min>=low46[a.id]-3,a.id+' clearance '+min)
    }
    assert.equal(ports.length,36)
    assert.ok(registered>0&&outside>10&&negative===1)
  }finally{
    globalThis.fetch=saved
    if(oldDocument===undefined)delete globalThis.document
    else globalThis.document=oldDocument
  }
})
