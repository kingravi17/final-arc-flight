import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dispatch, missions, evaluate, zoneReport, zoneCue, alignmentCue } from './public/missions.js'
import { getScore, missionScore } from './public/records.js'
import { precision } from './public/medals.js'
for (const m of missions.filter(m=>m.options.zone)) {
  test(m.name+' · steering and box cues agree with landing limits before rounding',()=>{
    const c=dispatch(m,0,false),z=c.zone
    assert.equal(alignmentCue(c,0),'CENTRED')
    for (const sign of [-1,1]) {
      const x=sign*(z.width+0.01)
      assert.match(alignmentCue(c,x),sign===1?/← .*TO CENTRE/:/→ .*TO CENTRE/)
      assert.equal(zoneCue(c,{z:z.aim,x}),'OUTSIDE RAILS')
      assert.match(alignmentCue(c,sign*z.width),/INSIDE/)
      assert.match(zoneCue(c,{z:z.aim,x:sign*z.width}),/IN BOX/)
    }
  })
  test(m.name+' · actual aim, first contact and stop govern the verified result',()=>{
    const c=dispatch(m,0,false),z=c.zone
    const f={done:true,v:0,ground:true,z:c.target,contact:{td:z.aim,sink:100,offset:0}}
    const score=()=>getScore({mode:'mission',mission:m.index,craft:0,m:f,outcome:'success'})
    assert.ok(evaluate(c,f))
    assert.equal(missionScore(c,f),1000)
    assert.equal(score(),1000)
    assert.ok(precision(c,f,[]).ok)
    assert.match(zoneCue(c,{z:z.aim}),/IN BOX/)
    f.contact.td=z.aim+z.radius
    assert.ok(evaluate(c,f))
    assert.ok(score()<1000)
    assert.ok(!precision(c,f,[]).ok)
    f.contact.td+=.01
    assert.equal(score(),0)
    assert.equal(zoneReport(c,f).checks[0].pass,false)
    f.contact.td=z.aim
    f.contact.offset=-z.width-.1
    assert.equal(score(),0)
    f.contact.offset=0
    f.contact.sink=z.sink+1
    assert.equal(score(),0)
    f.contact.sink=150
    f.z=c.target+z.stop+.01
    assert.equal(score(),0)
    f.z=c.target
    f.crash='Runway excursion'
    assert.equal(score(),0)
    assert.ok(!evaluate(c,{...f,crash:'',contact:null}))
  })
}
test('Verified V19 terrain maps match both GPU outputs',()=>{
  const data=JSON.parse(readFileSync('graphics/render19.json','utf8'))
  assert.deepEqual(Object.keys(data.files).sort(),['fields19.webp','moraine19.webp'])
  for (const [name,a] of Object.entries(data.files)){
    assert.deepEqual(a.dimensions,[2048,2048])
    assert.equal(createHash('sha256').update(readFileSync('public/'+name)).digest('hex'),a.sha256)
  }
})

