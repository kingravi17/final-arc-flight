import {test} from 'node:test'
import assert from 'node:assert/strict'
import {register38,salt38} from './public/rotation38.js'
import {daily,grade,measure} from './public/flight.js'
import {loadSite} from './public/geography.js'
import {inspect37,fly37} from './dispatch37.mjs'

// Synthetic draws stay inside this test process. Both cases previously
// exhausted the flight probe even though ordinary player inputs can win.
for(const [date,draw,airport,objective] of [
 ['2027-02-09',1384160853,'JAI',1],
 ['2027-04-17',1585468328,'SFO',2]
]){
 test(airport+' difficult weather passes the normal objective without changing the draw',async()=>{
   assert.ok(register38([[date,draw]]))
   const weather=daily(date)
   assert.equal(weather.a.id,airport)
   assert.equal(weather.objective,objective)
   const c={...weather,geo:await loadSite(weather.a)}
   assert.equal(fly37(c,objective===1?0:.5).objective,false)
   const {qa}=await inspect37(date)
   assert.ok(qa.serverValidated&&qa.objective&&qa.score>0&&qa.score<=1000)
   assert.deepEqual((await inspect37(date)).qa,qa)
   assert.equal(salt38(date),draw)
   assert.deepEqual(daily(date),weather)
   const {f}=fly37(c,qa.flare,qa.margin,qa.height,qa.bias,qa.power)
   assert.ok(f.done&&f.contact&&f.ground&&!f.crash)
   const actual=measure(f)
   assert.ok(objective===1?actual.td<=350:actual.sink<300)
   assert.equal(grade(c,actual).score,qa.score)
 })
}

test('Existing successful daily approaches retain their results',async()=>{
 for(const [date,score] of [['2026-12-29',853],['2026-12-30',926],['2026-12-31',918]]){
   const {qa}=await inspect37(date)
   assert.equal(qa.score,score)
   assert.ok(qa.objective&&qa.serverValidated)
 }
})
