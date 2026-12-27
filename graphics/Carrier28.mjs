// Replay a delayed pilot responding only to the displayed flight cues.
import {missions,deckPractice,evaluate} from '../public/missions.js'
import {carrierStart,carrierStep,deckLesson,qualificationReport} from '../public/carrier.js'
import {pathToFileURL} from 'node:url'
import {writeFileSync} from 'node:fs'
export const naval=missions.filter(m=>m.options.carrier)
export function flyQualification(c,ms=300,key=false,travel=1,mode='normal'){
  const f=carrierStart(c), queue=[]
  let lever=57
  for(let i=0;i<4500&&!f.done;i++){
    const cue=deckLesson(f,c)
    const action=cue?.action
    queue.push({
      y:action?.includes('↓') && !cue.label.startsWith('IN ')?travel:0,
      power:action==='FULL POWER',hook:action==='LOWER HOOK · J'
    })
    const u=queue.length>Math.round(ms*.06)?queue.shift():{y:0}
    if(mode==='idle'){
      u.y=0
    }else{
      if(mode==='early')lever=100
      if(u.power)lever=key?Math.min(100,lever+.5):100
      if(u.hook && mode!=='late')f.hook=true
      if(mode==='late' && f.t-f.joined>=6)f.hook=true
    }
    f.stickY=u.y
    u.throttle=lever
    carrierStep(f,c,u,1/60)
  }
  return {f,report:qualificationReport(c,f)}
}
export function qualifications28(){
  const rows=[]
  for(const m of naval)for(const stage of ['hook','foul','bolter']){
    const c=deckPractice(m,false,stage)
    for(const delay of [0,100,200,300,400,500])for(const keyboard of [false,true])for(const travel of [1,.9,.8]){
      const {f,report}=flyQualification(c,delay,keyboard,travel)
      rows.push({operation:c.operation,stage,delay,keyboard,travel,
        ok:evaluate(c,f),score:report.score,wire:f.wire,
        contact:!!f.contact,height:Math.round(f.clearance*3.28),
        seconds:+(f.t-f.joined).toFixed(2),failure:f.crash||f.failed||(!report.ok?report.tip:undefined)})
    }
  }
  return rows
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const rows=qualifications28()
  writeFileSync(new URL('./Carrier28.json',import.meta.url),JSON.stringify(rows,null,1)+'\n')
  console.log('Trials',rows.length,'passes',rows.filter(r=>r.ok).length,'failures',rows.filter(r=>!r.ok).slice(0,3))
}
