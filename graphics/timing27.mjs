import {checkride,powerTarget,report27} from '../public/checkride27.js'
import {start,step,measure,clamp} from '../public/flight.js'
import {airframe} from '../public/fleet.js'
import {loadSite} from '../public/geography.js'
function brake(f,c){
 let left=0,b=f.brakePressure,rev=f.reverse,v=f.v*.514444
 for(let i=0;i<400&&v>.25;i++){
  b+=(1-b)*.36;rev+=((v>26.75?1:0)-rev)*.2
  const d=.51+.000108*(v+f.headwind*.514444)**2+9.80665*b*airframe(c).brakes*(c.wet?.135:.202)+.38*rev
  left+=Math.max(0,v-.05*d)*.1;v-=.1*d
 }
 return c.target-f.z-left<=Math.max(1,f.v*.514444*.31)
}
function trial(c,coached,ramped){
 const f=start(c), commands=[]
 let lever=48, goal=48, bank=0, stop=Infinity, pull=Infinity
 for(let i=0;i<9000&&!f.done;i++){
   if(f.ground&&stop===Infinity&&brake(f,c))stop=i+18
   if(coached && !f.ground && pull===Infinity && f.h<=7.62)pull=i
   if(i%15===0){
     bank=f.ground||f.h<=14?0:clamp(-(f.x+2.8*f.vx+.3*f.roll)*.035,-.75,.75)
     if(coached&&!f.ground){
       const p=powerTarget(c,f)
       if(p!==goal)commands.push({time:i/60,power:p})
       goal=p
     }
   }
   lever=ramped?clamp(goal,lever-.5,lever+.5):goal
   const u={x:bank||0,y:i>=pull+14&&i<pull+68?1:0,gear:1,flaps:1,throttle:f.ground?0:lever,brake:i>=stop}
   step(f,c,u,1/60)
 }
 const m=measure(f), result=report27(c,f)
 return {date:c.date,id:c.a.id,startKt:c.sortie.initial.v,coached,ramped,commands,passed:result.ok,score:result.score,gate:f.gate27,sink:m.sink,offset:m.offset,stroke:m.stop-c.target,crash:m.crash,done:f.done}
}
export async function approaches27(count=8){
 const results=[]
 for(let j=0;j<count;j++){
   const c=checkride(new Date(Date.UTC(2026,11,20+j)).toISOString().slice(0,10))
   c.geo=await loadSite(c.a)
   for(const [coach,ramped] of [[false,false],[true,false],[true,true]]){
     results.push(trial(c,coach,ramped))
   }
 }
 return results
}
// Scripted reactions use a 60 Hz clock. Queue both the press and release
// using the visible prompt and report actual unpaused timing, in ms.
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {carrierStart,carrierStep,deckLesson,carrierGrade} from '../public/carrier.js'
import {missions,deckPractice,evaluate} from '../public/missions.js'
const decks=missions.filter(m=>m.options.carrier)
function delayed(c,delay,travel=1) {
 const f=carrierStart(c), q=[]
 let low=1
 for(let j=0;j<60*75&&!f.done;j++){
   const cue=deckLesson(f,c)
   const action=cue?.label.startsWith('NOW')?cue.action:''
   const x=action.includes('LEFT')?-travel:action.includes('RIGHT')?travel:0
   q.push({x,y:action.includes('DOWN')?travel:0})
   const input=q.length>Math.round(delay*.06)?q.shift():{x:0,y:0}
   f.stickX=input.x; f.stickY=input.y
   carrierStep(f,c,input,1/60)
   low=Math.min(low,f.coachRate)
 }
 return {pass:evaluate(c,f),pts:evaluate(c,f)?carrierGrade(f).score:0,bank:f.bankReleaseMs,pull:f.pullReleaseMs,low,cost:Math.abs(+(f.practiceClock-f.t+f.joined).toFixed(2))}
}

export function drills27(){
 const cases=decks.flatMap(m=>['final','line'].map(stage=>deckPractice(m,true,stage)))
 const rows=[]
 for(const c of cases){
   c.deckDrill.realTime=true
   for(const travel of [1,.91,.77,.6,.4,0])for(const delay of [0,100,200,250,300,350,400,500]){
     rows.push({mission:c.operation,lesson:c.deckDrill.stage,travel,delay,...delayed(c,delay,travel)})
   }
 }
 return rows
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const days=await approaches27(36),drills=drills27()
 const faults=days.filter(r=>!r.passed&&r.coached)
 console.log('Flown',days.length,'remaining',faults.length,'baseline clears',days.filter(r=>!r.coached&&r.passed).length)
 console.log(faults.map(f=>[f.id,f.startKt,f.ramped,f.crash||Math.round(f.sink||0),Math.round(f.gate?.error||0),Math.round(f.stroke||0)]))
 console.log('Full-speed trials',drills.length,'misses through 400 ms',drills.filter(r=>!r.pass&&r.travel&&r.delay<=400).length)
 writeFileSync(new URL('timing27.json',import.meta.url),JSON.stringify({days,drills},null,2)+'\n')
}
