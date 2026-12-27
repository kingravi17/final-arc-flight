import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {checkride,report27,energyGate27,dailyTest27} from './public/checkride27.js'
import {approaches27,drills27} from './graphics/timing27.mjs'
import {daily,start} from './public/flight.js'
import {plotVariant27} from './public/skyline.js'
import {siteDesign26} from './public/architecture25.js'

test('GPU parcel maps are the verified exports, with different service-yard layouts',()=>{
  const data=JSON.parse(readFileSync('graphics/render27.json'))
  for(const file of ['parcels27.webp','parcels27-1.webp']){
    const bytes=readFileSync('public/'+file)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),data.files[file].sha256)
    assert.ok(bytes.length<(file.includes('-1')?300000:950000))
  }
  for(const [night,dry,row] of [[true,false,3],[false,true,0],[false,false,2]]){
    const cells=new Set()
    for(let i=0;i<80;i++){
      const plan=plotVariant27(712,i*70,i*112,true,night,dry)
      assert.equal(plan.row,row)
      assert.deepEqual(plotVariant27(712,i*70,i*112,true,night,dry),plan)
      cells.add(plan.column)
    }
    assert.equal(cells.size,4)
  }
})
test('Named village and tower groups no longer share an outline within a row',()=>{
  for(const [id,group] of [
    ['DEL',[[-1315,-1972],[-1382,-1818],[-1274,-1923],[-470,-2276],[-384,-2363],[-357,-2362]]],
    ['BOM',[[-569,-844],[-558,-808],[-532,-762]]],
    ['INN',[[266,-732],[326,-644],[412,-601]]]
  ]){
    const names=new Set(group.map(([x,z])=>siteDesign26(id,x,z)[0]))
    assert.equal(names.size,group.length)
  }
})
test('Checkride is isolated from daily results and keeps the airport and weather',()=>{
  for(const day of ['2026-12-26','2026-12-27']){
    const c=checkride(day), ranked=daily(day)
    assert.equal(c.a.id,ranked.a.id)
    assert.equal(c.cross,ranked.cross)
    assert.ok(c.practice && c.sortie.id==='energy')
    assert.equal(start(ranked).v,140)
    assert.equal(start(c).v,checkride(day).sortie.initial.v)
    assert.equal(Math.abs(start(c).v-140),8)
    assert.equal(report27(c,{...start(c),crash:'Runway excursion'}).score,0)
    assert.ok(!report27(c,start(c)).ok)
  }
})
test('Seven UTC challenges plus the next date pass with either lever type. Constant power cannot pass these seeds.',async()=>{
  const cases=await approaches27()
  assert.equal(cases.length,24)
  for(const row of cases){
    assert.ok(row.done)
    assert.equal(row.passed,row.coached,JSON.stringify(row))
    if(row.coached){
      assert.equal(row.commands.length,2)
      assert.ok(row.score>=900&&row.score<=1000)
    }
  }
})
test('Full speed release lead accepts delayed reactions while leaving control and clock to the pilot',()=>{
  const results=drills27()
  for(const row of results){
    assert.equal(row.low,1)
    assert.equal(row.cost,0)
    if(!row.travel)assert.ok(!row.pass)
    else if(row.delay<=400)assert.ok(row.pass,JSON.stringify(row))
  }
})
test('Both player help pages expose an accessible contact without attaching private state',()=>{
  for(const page of ['privacy','support']){
    const s=readFileSync('public/'+page+'.html','utf8')
    const [link]=s.match(/mailto:[^"]+/)
    const email=new URL(link)
    assert.equal(email.pathname,'ravi.dypcoe@gmail.com')
    assert.deepEqual([...email.searchParams.keys()],['subject'])
    assert.ok(email.searchParams.get('subject').startsWith('Final Arc '))
    assert.match(s,/Keep receipts, device IDs and private log files out of email/)
  }
})

test('Trace coordinates on either side of zero round-trip through the shared history',async()=>{
  const {point}=await import('./public/recorder.js')
  const sample=point({},{t:1,x:-.4,z:-.3,h:-.01})
  assert.deepEqual(sample,[1,0,0,0])
  assert.deepEqual(sample,JSON.parse(JSON.stringify(sample)))
})

test('Checkride thresholds include the exact readings shown and require the initial power correction',()=>{
  const c=checkride('2026-12-27'),gate=energyGate27(136.98,-12.4,true)
  const f={...start(c),gate27:gate,contact:{sink:380.4,offset:0},v:0,done:true,ground:true,z:c.target+100.4}
  assert.ok(report27(c,f).ok)
  assert.equal(report27(c,{...f,contact:{sink:380.6,offset:0}}).ok,false)
  assert.equal(report27(c,{...f,z:c.target+100.6}).ok,false)
  assert.ok(energyGate27(143.04,12.4,true).ok)
  for(const attempt of [[143.06,0,true],[141,12.6,true],[140,0,false]])assert.ok(!energyGate27(...attempt).ok)
  assert.match(report27(c,{...f,x:28,crash:'Runway excursion'}).tip,/right edge/)
  assert.match(report27(c,{...f,x:-28,crash:'Runway excursion'}).tip,/left edge/)
})
test('Checkride remembers passes only, including legacy scores',()=>{
  const c=checkride('2026-12-27')
  for(const [result,passed] of [[700,false],[900,true],[{passed:947},true],[undefined,false]]){
    assert.equal(dailyTest27(null,null,()=>result).tile(c).includes('★'),passed)
  }
})

test('A tap or moving the lever through the checkride cue cannot count as a hold',()=>{
  for (const day of ['2026-12-26','2026-12-27']) {
    const c=checkride(day),f=start(c),goal=c.sortie.fast?21:76
    const hold=(n,throttle)=>{for(let i=0;i<n;i++)c.sortie.progress(c,f,{throttle},1/60)}
    hold(15,goal)
    hold(3,48)
    hold(59,goal+5)
    assert.equal(!!f.setPower27,false)
    hold(1,goal+5)
    assert.equal(f.setPower27,true)
  }
})
