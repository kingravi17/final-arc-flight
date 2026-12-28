import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {day,daily,start,step,clamp} from './public/flight.js'
import {dispatch,missions} from './public/missions.js'
import {describe,makeRun,classify,rates,totals} from './public/runs34.js'
import {ledger,localBoard34} from './public/ledger34.js'
import {runAPI,validRun} from './functions/runs34.js'
import {gateway} from './functions/guard29.js'
const schema=readFileSync('schema.sql','utf8')
const key=n=>n.toString(16).padStart(32,'0')
function lab(){
  const db=new DatabaseSync(':memory:')
  db.exec(schema.split('-- Independent of the legacy')[0])
  db.prepare('INSERT INTO flights(day,attempt,pilot,name,country,score,crash,stamp,source) VALUES(?,?,?,?,?,?,?,?,?)')
    .run(day(),key(90),key(2),'Historical','IN',999,0,0,'legacy')
  db.exec(schema)
  db.exec(schema)
  const sql={exec:(q,...args)=>({toArray:()=>db.prepare(q).all(...args)})}
  let seq=0
  const api=async(arg,headers={})=>{
    const get=typeof arg==='string',del=arg===null
    const req=new Request('https://example.test/api/runs'+(get?'?'+arg:''),{
      method:get?'GET':del?'DELETE':'POST',
      headers:{'CF-Connecting-IP':'synthetic-'+(++seq),...headers},
      body:get||del?null:JSON.stringify(arg)})
    const res=await gateway(req,r=>runAPI(r,sql,fn=>{
      db.exec('BEGIN')
      try{const z=fn();db.exec('COMMIT');return z}catch(e){db.exec('ROLLBACK');throw e}
    }))
    return {status:res.status,...await res.json()}
  }
  return {db,api}
}
function dailyRun(){
  const c=daily(),f=start(c)
  while(!f.done&&f.t<160){
    const x=f.ground?0:clamp(-f.x*.035-(f.yaw+c.cross*.075)*.19,-1,1)
    const y=f.h>12?clamp(((300-f.z)*.0524-f.h)*.025,-.18,.18):0
    step(f,c,{x,y,gear:1,throttle:f.ground?0:48,brake:f.ground},1/60)
  }
  const row={...makeRun(describe(c),c,f),scope:'stats',receipt:key(1)}
  assert.equal(row.outcome,'success')
  return {c,f,row}
}
test('Additive migration, anonymous opt-in, explicit public choice, duplicate retry, name protection and receipts',async()=>{
  const {db,api}=lab(),{row}=dailyRun()
  assert.equal(db.prepare('SELECT name FROM flights').get().name,'Historical')
  assert.equal((await api(row)).status,200)
  assert.equal((await api(row)).retry,true)
  const named={...row,scope:'named',country:'IN',name:'Demo',consent:true}
  assert.equal((await api(named)).status,409)
  const q='date='+day()+'&mission='+row.id
  const onlyStats=await api(q)
  assert.equal(onlyStats.attempts,1)
  assert.equal(onlyStats.best,row.score)
  assert.deepEqual(onlyStats.rows,[])
  assert.equal((await api({...row,receipt:key(2),scope:'anonymous'})).rank,1)
  assert.equal((await api({...named,receipt:key(3)})).rank,2)
  const d=await api(q)
  assert.deepEqual(d.rows.map(r=>r.name),['Anonymous','Demo'])
  assert.equal(d.rows[0].country,null)
  assert.equal(d.success,3)
  assert.equal(d.attempts,3)
  assert.doesNotMatch(JSON.stringify(d),/receipt|pilot|started|stamp|metrics|Historical|synthetic|nickname/)
  assert.equal((await api(null,{'X-Arc-Erase':key(3)})).ok,true)
  assert.equal((await api(null,{'X-Arc-Erase':key(3)})).ok,true)
  assert.equal((await api(q)).attempts,2)
  assert.equal(db.prepare('SELECT count(*) n FROM flights').get().n,1)
})
test('No path, nickname or cross-flight identifier by default. Reject forged grade, wrong seed, dates and extra metadata',async()=>{
  const {row}=dailyRun(),{api}=lab()
  for(const changes of [
    {name:'Someone'},{consent:true},{country:'US'},{pilot:key(1)},{id:'not-a-flight'},
    {scope:'anonymous',name:'Someone'},{scope:'named',name:'Demo',country:'IN'},
    {scope:'named',name:'<img>',country:'IN',consent:true},
    {scope:'named',name:'Demo',country:'IN',consent:true,path:[]},
    {score:1001},{score:row.score===999?998:999},{date:day(1)},{seed:row.seed+1},{version:0},
    {rules:'old'},{stamp:0},{seconds:2},{m:{...row.m,gear:0}},
    {m:{...row.m,contact:{...row.m.contact,extra:1}}},
    {m:{...row.m,contact:{...row.m.contact,sink:1800}}},{m:{...row.m,ringOffsets:[{id:2}]}},
    {path:[[1,1,1,1],[0,1,1,1]]}
  ]) assert.equal(validRun({...row,...changes}),false,JSON.stringify(changes))
  assert.equal((await api(row,{'X-Arc-Pilot':key(1)})).status,400)
  assert.equal((await api('receipt='+key(1))).status,400)
  assert.equal((await api(row,{Origin:'https://other.test'})).status,403)
  assert.equal((await api({...row,m:'X'.repeat(15000)})).status,413)
  assert.equal((await api(null)).status,400)
  await api(row)
  assert.deepEqual((await api('view=radar')).paths,[])
  const path=[[0,0,0,0],[1,0,0,2]]
  await api({...row,path,receipt:key(4)})
  const d=await api('view=radar')
  assert.deepEqual(d.paths[0].path,path)
  assert.doesNotMatch(JSON.stringify(d),/name|country|receipt|stamp|pilot/)
})
test('Resolved denominator excludes abandoned attempts. Mission archive survives rotation, separates versions and challenge seeds',async()=>{
  const {db,api}=lab()
  const old=day(-14),c=dispatch(missions[1],0,false),s=start(c)
  const header=describe(c,Date.parse(old)+123000)
  const rows=[]
  for(const [i,flags] of [{},{done:true,failed:'Missed'},{done:true,crash:'Gear up'}].entries()){
    const r={...makeRun(header,c,{...s,t:3,...flags}),receipt:key(i+1),scope:'stats'}
    rows.push(r)
    assert.equal((await api(r)).status,200)
  }
  const q='mission='+header.id+'&period=all'
  assert.equal((await api('date='+day()+'&mission='+header.id)).attempts,0)
  const a=await api(q)
  assert.deepEqual([a.attempts,a.abandoned,a.failure,a.crash,a.success],[3,1,1,1,0])
  assert.deepEqual(rates(a),{resolved:2,success:'0.0%',failure:'100.0%'})
  assert.deepEqual(a.history.map(h=>[h.id,h.date,h.seconds]),[[header.id,old,9]])
  assert.equal((await api(q+'&seed='+(header.seed+1))).attempts,0)
  assert.equal(localBoard34(rows,{mission:header.id,period:'all'}).attempts,3)
  assert.equal(rates(totals([{outcome:'abandoned',seconds:2}])).success,'—')
  db.exec("UPDATE runs34 SET version=99 WHERE outcome='failure'")
  db.exec("UPDATE runs34 SET rules='old' WHERE outcome='crash'")
  assert.equal((await api(q)).attempts,1)
  assert.equal(classify(c,{crash:'Rotation missed',done:true}).outcome,'failure')
})
test('A private result survives without submission. A later opt-in shares only new anonymous attempts, including restart and crash', async t=>{
  const {c,f,row}=dailyRun(),rows=new Map(),prefs={},requests=[]
  let n=0
  const store={async put(r){rows.set(r.receipt,structuredClone(r))},async list(){return [...rows.values()]}}
  const events={addEventListener(){},setTimeout(){}}
  const j=ledger(()=>key(++n),k=>prefs[k],(k,v)=>prefs[k]=v,store,events)
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    const r=JSON.parse(options.body)
    assert.ok(validRun(r))
    assert.equal(options.credentials,'omit')
    requests.push(r)
    return Response.json({ok:true})
  })
  const privateFlight={...f,done:false}
  const a=j.begin(c,privateFlight)
  privateFlight.done=true
  a.sample();a.end('Exited')
  assert.equal(requests.length,0)
  assert.equal(rows.get(key(1)).outcome,'success')
  assert.equal(rows.get(key(1)).score,row.score)
  await j.change({stats:true})
  const b=j.begin(c,start(c));b.end('Restarted');b.end('Exited')
  const crash=start(c),d=j.begin(c,crash)
  crash.done=true;crash.crash='Gear up';d.sample();d.end()
  const safe={...f,done:false},s=j.begin(c,safe);safe.done=true;s.sample();s.end()
  await j.sync()
  assert.deepEqual(requests.map(r=>r.outcome),['abandoned','crash','success'])
  assert.equal(rows.size,4)
  assert.equal(await j.publish(safe.run34,'Pilot','IN',true),false)
  for(const r of requests){
    assert.equal(r.scope,'stats')
    assert.doesNotMatch(JSON.stringify(r),/pilot|country|name|track|path|device|account/i)
  }
})
test('A stale public daily score cannot displace today. Anonymous stats stay with their original UTC event',async()=>{
  const c=daily(day(-1)),{api}=lab()
  const r={...makeRun(describe(c,Date.parse(c.date)+500),c,start(c)),receipt:key(1),scope:'stats'}
  assert.equal((await api(r)).ok,true)
  assert.equal((await api('date='+day(-1))).abandoned,1)
  assert.equal((await api('date='+day())).attempts,0)
  assert.equal((await api('period=week&date='+day(-1))).attempts,1)
  assert.equal((await api('period=month&date='+day(-1))).attempts,1)
})

test('Unranked carrier qualifications keep their own score and elapsed time without crediting the scripted entry',async()=>{
  const {naval,flyQualification}=await import('./graphics/Carrier28.mjs')
  const {deckPractice}=await import('./public/missions.js')
  for(const m of naval)for(const stage of ['hook','foul','bolter']){
    const c=deckPractice(m,false,stage),{f,report}=flyQualification(c,300)
    assert.ok(report.ok,stage)
    const body={...makeRun(describe(c),c,f),receipt:key(11),scope:'stats'}
    assert.equal(body.score,report.score)
    assert.ok(Math.abs(body.seconds-(f.t-f.joined))<.001)
    assert.equal(validRun(body),true,JSON.stringify(body))
    assert.equal(validRun({...body,scope:'anonymous'}),false)
  }
})
test('Opting out cancels unsent shares. A new opt-in never links or sends an earlier private run',async t=>{
  const {c,f,row}=dailyRun(),rows=new Map(),prefs={},requests=[]
  let n=0
  const events={addEventListener(){},setTimeout(){}}
  const store={async put(r){rows.set(r.receipt,structuredClone(r))},async list(){return [...rows.values()]}}
  const j=ledger(()=>key(++n),k=>prefs[k],(k,v)=>prefs[k]=v,store,events)
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push(JSON.parse(options.body))
    return new Response('{}',{status:503})
  })
  t.mock.method(globalThis,'setTimeout',()=>1)
  await j.change({stats:true,board:true})
  const s={...f,done:false},a=j.begin(c,s)
  s.done=true;a.sample()
  await j.send(s.run34)
  assert.equal(rows.get(key(1)).delivery,'pending')
  await j.change({})
  assert.equal(rows.get(key(1)).delivery,'cancelled')
  const count=requests.length
  const b=j.begin(c,start(c));b.end('Exited')
  await j.change({stats:true,board:true});await j.sync()
  assert.equal(requests.length,count)
  assert.equal(rows.get(key(2)).post,undefined)
})
test('Submission throttling and unchanged retries cannot multiply public leaderboard rows',async t=>{
  const instant=Date.now()
  t.mock.method(Date,'now',()=>instant)
  const {api}=lab(),{row}=dailyRun(),headers={'CF-Connecting-IP':'local-limiter'}
  for(let i=0;i<61;i++){
    const d=await api({...row,scope:'anonymous'},headers)
    assert.equal(d.status,i<60?200:429)
  }
  const d=await api('date='+day())
  assert.equal(d.attempts,1)
  assert.equal(d.rows.length,1)
})
