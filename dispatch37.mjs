import {day,daily,start,step,grade,measure,goals,clamp} from './public/flight.js'
import {makeRun,describe} from './public/runs34.js'
import {validRun} from './functions/runs34.js'
import {loadSite} from './public/geography.js'
import {landscape37} from './public/daily37.js'
import {survey37} from './public/survey37.js'
import {profile} from './survey37.mjs'
import {airframe} from './public/fleet.js'
import {pathToFileURL} from 'node:url'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
// A control-only flight probe, with no access to game accounts or public scores.
function stopping(f,c){
 let left=0,b=f.brakePressure,rev=f.reverse,v=f.v*.514444
 for(let i=0;i<400&&v>.25;i++){
  b+=(1-b)*.36;rev+=((v>26.75?1:0)-rev)*.2
  const d=.51+.000108*(v+f.headwind*.514444)**2+9.80665*b*airframe(c).brakes*(c.wet?.135:.202)+.38*rev
  left+=Math.max(0,v-.05*d)*.1;v-=.1*d
 }
 return left
}
export function fly37(c,flare=.5,margin=0,height=5.8,bias=0,power=48){
 const f=start(c)
 let stop=Infinity,pull=Infinity,bank=0
 for(let i=0;i<9600&&!f.done;i++){
  if(f.ground&&stop===Infinity&&c.target-f.z-stopping(f,c)<=margin+Math.max(1,f.v*.514444*.31))stop=i+18
  if(!f.ground&&pull===Infinity&&f.h<=height)pull=i
  if(i%15===0)bank=f.ground||f.h<=14?0:clamp(-(f.x+2.8*f.vx+.3*f.roll)*.035,-.75,.75)
  const guide=f.h>13?clamp(((300+bias-f.z)*.0524-f.h)*.025,-.18,.18):0
  const u={x:bank||0,y:i>=pull&&i<pull+65?flare:guide,gear:1,flaps:1,throttle:f.ground?0:power,brake:i>=stop}
  step(f,c,u,1/60)
 }
 const m=measure(f),g=grade(c,m)
 return {f,flare,margin,height,bias,power,score:g.score,objective:g.parts[2]===200,stop:Math.round(m.stop),td:Math.round(m.td),sink:Math.round(m.sink),crash:m.crash}
}
// Try the established approaches first so a successful probe keeps exactly
// the same controls. Some wind and elevation combinations need a different
// aiming point or more thrust through the flare. Bound the fallback to 48
// control sets. Each may make one extra braking pass for a stop objective.
function* approaches37(objective){
 yield [objective===1?0:.5,5.8,0,48]
 yield* [[1,4,-70],[.72,4.2,0],[.72,5.3,-65],[.67,3.5,0],[.85,4.4,65],
         [.9,3.2,0],[0,7,-60],[0,7,60],[.5,5,100],[.5,5.8,0,49]]
 for(const bias of [-130,-30,90])
   for(const power of [48,49,47,50])
     for(const flare of [0,.4,.7,1])yield [flare,5.8,bias,power]
}
export async function inspect37(date){
 const c=daily(date),a=c.a,m=await loadSite(a)
 assert.equal(c.date,new Date(date).toISOString().slice(0,10))
 assert.deepEqual(c,daily(date))
 assert.deepEqual(profile(a,m),survey37[a.id],a.id+' map profile drift')
 assert.ok(m.osm.buildings.length&&m.osm.apron.length&&m.osm.taxi.length&&m.osm.roads.length,a.id+' missing airport geometry')
 assert.ok(c.target>400&&c.target<=a.len-180&&Math.abs(c.cross)<=25)
 c.geo=m
 for(let z=-4540;z<=0;z+=40)assert.ok(m.altitude(0,z)<(300-z)*.0524,'Blocked final at '+z)
 let check
 for(const [flare,height,bias,power=48] of approaches37(c.objective)){
   let other=fly37(c,flare,0,height,bias,power)
   if(c.objective===3&&!other.objective&&other.f.contact)other=fly37(c,flare,other.stop-c.target,height,bias,power)
   if(other.objective&&other.f.done&&other.f.contact&&other.f.ground&&!other.crash){
     check=other
     break
   }
   if(!check||other.score>check.score)check=other
 }
 const {f,...trial}=check
 assert.ok(f.done&&f.contact&&!f.crash&&f.ground&&trial.objective&&trial.score>0&&trial.score<=1000,date+' '+a.id+' objective '+c.objective+' '+JSON.stringify(trial))
 const now=Date.parse(date)+43200000
 const body=JSON.parse(JSON.stringify({...makeRun(describe(c,now),c,f),receipt:'b'.repeat(32),scope:'stats'}))
 // Run the server date guard against a simulated noon in this isolated CLI.
 const clock=Date.now
 try{Date.now=()=>now
 assert.ok(validRun(body,now),date+' server rejected fixture '+JSON.stringify(trial))
 assert.ok(!validRun({...body,score:body.score+1},now),'score change accepted')
 }finally{Date.now=clock}
 const {name,note}=landscape37(a)
 return {date,activation:date+'T00:00:00Z',city:a.city,airport:a.id,runway:a.rwy,seed:c.seed,mission:name,note,
 objective:goals[c.objective],weather:{time:c.time,visibility:c.vis,crossKt:c.cross,headKt:c.head,wet:c.wet},
 target:c.target,layerCounts:Object.fromEntries(Object.entries(m.osm).map(([k,v])=>[k,v.length])),
 forecast:'Simulated, fixed for the UTC day',qa:{...trial,serverValidated:true},state:'tested'}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [first=day(1),count='1',out]=process.argv.slice(2)
 assert.ok(/^20\d\d-\d\d-\d\d$/.test(first)&&new Date(first).toISOString().startsWith(first))
 assert.ok(Number.isInteger(+count)&&+count>=1&&+count<=366)
 let failed=0
 for(let i=0;i<+count;i++){
  const date=new Date(Date.parse(first)+i*86400000).toISOString().slice(0,10)
  try{
   const report=await inspect37(date)
   if(out){await mkdir(out,{recursive:true});await writeFile(resolve(out,date+'.json'),JSON.stringify(report,null,2)+'\n')}
   console.log(date,report.airport,report.mission,report.weather.time,report.weather.visibility,report.weather.crossKt,report.qa.score,report.qa.stop-report.target)
  }catch(e){failed++;console.error('HOLD',date,e.message.slice(0,220))}
 }
 if(failed)process.exitCode=1
}
