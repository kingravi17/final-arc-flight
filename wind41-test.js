import {test} from 'node:test'
import assert from 'node:assert/strict'
import {windAt,daily,start,step} from './public/flight.js'
import {loadSite} from './public/geography.js'

const c={...daily('2026-12-29'),cross:15,head:8,gust:2.2,seed:513}
const geo=(kind,slope=0)=>({ground:()=>kind,altitude:x=>slope*(x-850)})
const read=(x,extra={},h=60,z=-1200,t=47)=>windAt({...c,...extra},h,z,t,x)
test('Local air differs on lateral diversions and is independent of sampling order',async()=>{
 const site=await loadSite(c.a)
 const extra={geo:site}
 const first=read(1430,extra)
 for(let x=-12000;x<14000;x+=79)read(x,extra)
 const other=read(-1430,extra)
 assert.deepEqual(first,read(1430,extra))
 assert(Math.hypot(first.cross-other.cross,first.head-other.head)>.6)
 assert.notEqual(first.up,other.up)
 assert.deepEqual(windAt(c,60,-1200,47),read(0))
})
test('City shelter, exposed water and slope lift fade smoothly with height',()=>{
 const city={geo:geo(4)},water={geo:geo(7)}
 assert(read(850,city).cross<read(850,water).cross-2)
 assert.deepEqual(read(850,city,900),read(850,water,900))
 assert(read(850,{geo:geo(2,.14)}).up>read(850,{geo:geo(2,-.14)}).up+.5)
 const edge={geo:{altitude:()=>0,ground:x=>x<840?4:7}}
 for(const x of [75,120,525,720,840,960]){
   const a=read(x-.01,edge),b=read(x+.01,edge)
   for(const k of ['head','cross','up'])assert(Math.abs(a[k]-b[k])<.01)
 }
})
test('A microburst is localized in both dimensions and the steady-wind setting stays steady',()=>{
 const shear={real:true,shear:true}
 assert(read(0,shear,50,-970).shear)
 assert(!read(1300,shear,50,-970).shear)
 assert.deepEqual(read(-1500,{geo:geo(7),gust:0}),read(1100,{geo:geo(4),gust:0},60,210,82))
})
test('The local wind is applied to the airframe instead of just changing an instrument',()=>{
 const go=kind=>{
    const flight={...c,geo:geo(kind)}
    const f={...start(flight),h:120,x:850,z:-1700,t:3,vx:1,vz:68}
    for(let i=0;i<100;i++)step(f,flight,{x:0,y:0,gear:1,flaps:1,throttle:48,brake:0},.02)
    return f
 }
 const exposed=go(7),sheltered=go(4)
 assert(exposed.wind>sheltered.wind)
 assert(Math.abs(exposed.v-sheltered.v)>.25)
 assert(Math.abs(exposed.vx-sheltered.vx)>.001)
})
