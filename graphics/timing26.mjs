// Scripted reactions use a 60 Hz clock. Queue both the press and release
// using the visible prompt and report actual unpaused timing, in ms.
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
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
 return {pass:evaluate(c,f),pts:evaluate(c,f)?carrierGrade(f).score:0,bank:f.bankReleaseMs,pull:f.pullReleaseMs,low,cost:+(f.practiceClock-f.t+f.joined).toFixed(2)}
}
const rows=[]
const cases=decks.flatMap(m=>['final','line'].map(stage=>deckPractice(m,true,stage)))
for (const travel of [1,.7,.5,.4,.3]) {
  for (const delay of [0,100,200,250,300,350,400,450,500,550,600,750]) {
    const results=cases.map(c=>delayed(c,delay,travel))
    const actual=results.flatMap(r=>[r.pull,r.bank].filter(v=>v!=null))
    rows.push({
      travel,delayMs:delay,
      passes:results.filter(r=>r.pass).length,
      scores:results.map(r=>r.pts),
      longestExtensionSeconds:Math.max(...results.map(r=>r.cost)),
      maxTimingErrorMs:Math.max(...actual.map(v=>Math.abs(v-delay))),
    })
    assert.equal(actual.length,9,JSON.stringify({travel,delay,results}))
  }
}
const drills=cases.map(c=>c.operation+' '+c.deckDrill.stage)
writeFileSync(new URL('./timing26.json',import.meta.url),JSON.stringify({drills,rows},null,2)+'\n')
console.log(rows.reduce((n,r)=>n+r.passes,0),'passes in',rows.length*drills.length,'scripted approaches')
assert.ok(rows.every(r=>r.passes===drills.length && r.maxTimingErrorMs<=9))
