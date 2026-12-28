import {test} from 'node:test'
import assert from 'node:assert/strict'
import {airportLight37, shadowSlopes37, skyLongitude37, drift37, cloudCover37} from './public/daylight37.js'
import {solarVector} from './public/sky14.js'
import {atmosphere} from './public/weather.js'
import ports from './public/ports.js'
import * as T from './public/three.js'

function mission(id,date='2028-02-29',time='Day') {
  return {a:ports.find(a=>a.id===id),date,time,vis:'Clear',seed:Date.parse(date)/86400000}
}
const near=(a,b,epsilon=1e-7)=>assert.ok(Math.abs(a-b)<epsilon,a+' != '+b)

test('Solar geometry follows the selected season, hemisphere and field rotation',()=>{
  const winter='2026-01-15',summer='2026-06-15'
  const london=airportLight37(mission('LHR',summer))
  assert.ok(london.elevation>airportLight37(mission('LHR',winter)).elevation+20)
  assert.ok(airportLight37(mission('SYD',summer)).elevation+20<airportLight37(mission('SYD',winter)).elevation)
  assert.ok(airportLight37(mission('LHR',summer,'Dawn')).azimuth<90)
  assert.ok(airportLight37(mission('LHR',summer,'Dusk')).azimuth>270)
  assert.ok(airportLight37(mission('SYD',summer)).utcMinute<london.utcMinute)
  const c=mission('SFO'), [x,y,z]=solarVector(c)
  c.a={...c.a,hdg:c.a.hdg+180}
  const [xx,yy,zz]=solarVector(c)
  near(x,-xx);near(y,yy);near(z,-zz)
  c.time='Night'
  assert.equal(airportLight37(c).moon,true)
})

test('Mapped shadows and dome light agree in either hemisphere for every runway',()=>{
  for (const a of ports)for(const date of ['2028-02-29','2027-06-20','2027-12-22']){
    for (const time of ['Day','Dawn','Night','Dusk']){
      const c={a,date,time}
      const direction=solarVector(c),[x,y,z]=direction
      const {east,forward,utcMinute}=shadowSlopes37(c)
      assert.ok(Number.isFinite(utcMinute))
      assert.deepEqual(direction,solarVector({...c}))
      near(Math.hypot(x,y,z),1)
      assert.ok(y>.12)
      near(x+east*y,0)
      near(z-forward*y,0)
      const u=skyLongitude37(direction)
      assert.ok(u>=0&&u<1)
      const angle=u*2*Math.PI
      near(-Math.cos(angle)*Math.hypot(x,z),x)
      near(Math.sin(angle)*Math.hypot(x,z),z)
    }
  }
})

test('Wind advects cloud cover past the projected sun ray without sign reversals',()=>{
  near(drift37(1,10),5.14444,.001)
  near(drift37(300,-10),-drift37(300,10))
  assert.ok(drift37(4500,18)>drift37(60,18))
  assert.ok(drift37(15000,25)<2200)
  const group={position:{x:0,z:0},children:[{position:{x:25,y:100,z:0},scale:{x:96,y:32}}]}
  const point={x:0,y:0,z:0}, direction={x:.25,y:1,z:0}
  assert.ok(cloudCover37(group,point,direction)>.8)
  group.position.x=drift37(30,10)
  assert.equal(cloudCover37(group,point,direction),0)
  group.position.x=0
  point.y=140
  assert.equal(cloudCover37(group,point,direction),0)
})

test('Moving cloud layers use distinct feathered profiles without expanding the texture budget',()=>{
  const layers=[]
  const cloud=atmosphere(mission('BOM'),new T.Scene(),(w,h,paint)=>{
    const data=new Uint8ClampedArray(w*h*4)
    paint({createImageData:()=>({data}),putImageData(){}},w,h)
    layers.push(data)
    for(let x=0;x<w;x++) {
      assert.equal(data[x*4+3],0)
      assert.equal(data[(w*(h-1)+x)*4+3],0)
    }
    return new T.CanvasTexture({width:w,height:h})
  })
  assert.ok(cloud.children.length<=38)
  assert.equal(cloud.userData.layers.length,3)
  assert.ok(layers.reduce((sum,p)=>sum+p.length,0)<=384*160*4)
  assert.notDeepEqual(layers[0],layers[1])
  assert.notDeepEqual(layers[1],layers[2])
})
