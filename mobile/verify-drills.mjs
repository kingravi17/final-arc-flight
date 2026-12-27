// Use files extracted by verify.py --extract. This test never sends telemetry.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const file=name=>pathToFileURL(resolve(process.argv[2], name)).href
const {deckPractice,missions,evaluate}=await import(file('missions.js'))
const {carrierStart,carrierStep}=await import(file('carrier.js'))
const results=[]
for(const mission of missions.filter(m=>m.options.carrier)){
  for(const stage of ['final','line']){
    const c=deckPractice(mission,true,stage), f=carrierStart(c)
    for(let tick=0;tick<6000 && !f.done; tick++)
      carrierStep(f,c,{throttle:57,x:0,y:0},1/60)
    assert.ok(f.done)
    const passed=evaluate(c,f)
    assert.equal(passed,false)
    assert.equal(f.bankWork,0)
    assert.equal(f.pullWork,0)
    results.push({mission:mission.options.operation,stage,wire:f.wire,passed})
  }
}
assert.equal(results.length,6)
assert.equal(results.filter(row=>row.wire).length,2)
console.log(JSON.stringify(results,null,2))
