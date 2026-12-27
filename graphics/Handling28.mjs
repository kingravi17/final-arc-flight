import {carrierStart,carrierStep} from '../public/carrier.js'
import {dispatch,missions} from '../public/missions.js'
import {pathToFileURL} from 'node:url'
import fs from 'node:fs'
export function handling28(operation,stick,seconds=12,power=73,rate=60,release=seconds,reverse=seconds,direct=false){
  const c=dispatch(missions.find(m=>m.options.operation===operation),3,true)
  c.directBank=direct
  const f=carrierStart(c),trace=[]
  let heading=0,minimumRate=Infinity,peakRoll=0,peakVelocity=0,peakTurn=0,peakReverse=0,stationary=0
  const round=v=>Math.round(v*100)/100
  for(let i=0;i<rate*seconds&&!f.done;i++){
    const prev=f.heading,t=i/rate
    carrierStep(f,c,{x:t>=release?0:t>=reverse?-stick:stick,throttle:power,y:0},1/rate)
    const inc=(f.heading-prev+540)%360-180
    heading+=inc
    peakRoll=Math.max(peakRoll,Math.abs(f.roll))
    peakVelocity=Math.max(peakVelocity,Math.abs(f.rollRate))
    peakTurn=Math.max(peakTurn,heading*Math.sign(stick))
    peakReverse=Math.max(peakReverse,peakTurn-heading*Math.sign(stick))
    if(t>=1 && t<Math.min(release,reverse)){
      minimumRate=Math.min(minimumRate,inc*rate*Math.sign(stick))
      if(Math.abs(inc*rate)<.15)stationary+=1/rate
    }
    if((i+1)%rate===0)trace.push([f.t,heading,f.roll,f.rollRate,f.pitch,f.vs,f.h,f.airspeed].map(round))
  }
  return {operation,direct,stick,seconds,power,rate,release,reverse,heading:round(heading),peakTurn:round(peakTurn),peakReverse:round(peakReverse),peakRoll:round(peakRoll),peakVelocity:round(peakVelocity),minimumRate:round(minimumRate),stationary:round(stationary),ended:f.crash||f.failed||f.done,trace}
}
if(pathToFileURL(process.argv[1]).href===import.meta.url){
 const rows=[]
 for(const direct of [false,true])
 for(const op of ['carrier','crosswind','storm'])for(const sign of [-1,1]){
  for(const x of [.075,.15,.25,.38,.5,.7,.85,1]){
    rows.push(handling28(op,sign*x,12,73,60,12,12,direct))
    rows.push(handling28(op,sign*x,14,73,60,6,14,direct))
    rows.push(handling28(op,sign*x,22,73,60,22,10,direct))
  }
  rows.push(handling28(op,sign,55,90,60,55,55,direct))
 }
 fs.writeFileSync(process.argv[2],JSON.stringify({columns:['seconds','relative unwrapped heading','bank','roll rate','pitch','climb m/s','height m','kt'],rows},null,1))
 for(const row of rows.filter(r=>r.operation==='carrier'&&r.stick>0&&r.reverse===r.release&&r.release===r.seconds)){
  console.log(row.stick,row.seconds,'steady / paused',row.minimumRate,row.stationary,'course',row.heading,'bank',row.trace.slice(0,11).map(t=>t[2]).join(','))
 }
}
