import {test} from 'node:test'
import assert from 'node:assert/strict'
import {day,daily,start} from './public/flight.js'
import {ledger,localBoard34} from './public/ledger34.js'
import {rankable,averageEligible,rules,edition} from './public/runs34.js'
import {standings40,metric40,rankingControls40} from './public/runView34.js'
import {localBoard} from './public/board.js'

const date=day()
const flight=(score,name='Ravi',country='IN',extra={})=>({
  date,seed:9,id:'daily-HYD',stamp:1234,seconds:65,score,outcome:score?'success':'crash',
  post:{scope:'named',name,country,consent:true,...(!score?{averageConsent:true}:{})},
  ...extra
})
function journal(events={addEventListener(){},setTimeout(){}}){
  const entries=new Map(),preferences={}
  const store={put:async row=>entries.set(row.receipt,structuredClone(row)),list:async()=>[...entries.values()]}
  let next=0
  return ledger(()=>String(++next),k=>preferences[k],(k,v)=>preferences[k]=v,store,events)
}
test('Zero flights have no rank, even with a stale positive crash score or rank',()=>{
  const crash=flight(0,'Ravi','IN',{score:800,rank:3})
  const zero=flight(0,'Ace','GB',{outcome:'success',rank:4})
  assert.equal(rankable(crash),false)
  assert.equal(rankable(zero),false)
  assert.equal(averageEligible(zero),true)
  for(const group of ['runs','name','country']){
    const d=localBoard34([zero,crash],{group})
    assert.equal(d.best,null)
    assert.deepEqual(d.rows,[])
    assert.ok(d.attemptsList.every(r=>r.score===0&&!r.rank))
  }
  const legacy=localBoard([{pilot:'a',score:999,m:{crash:'Water'}},{pilot:'b',score:0,m:{}}],'a')
  assert.deepEqual([legacy.rows,legacy.rank,legacy.pilots,legacy.attempts],[[],null,2,2])
})
test('Local nickname + flag averages include only explicit shared zero scores in the selected scope',()=>{
  const rows=[flight(800),flight(0),flight(900,'Ravi','GB'),flight(700,'ravi'),flight(0,'Zed','FR'),
    flight(0,'Ravi','IN',{post:{scope:'named',name:'Ravi',country:'IN',consent:true}}),
    flight(950,'Ravi','IN',{post:{scope:'anonymous'}}),flight(930,'Ravi','IN',{post:null}),
    flight(12,'Ravi','IN',{date:day(-1)}),flight(600,'Ravi','IN',{seed:60}),
    flight(400,'Ravi','IN',{id:'flight-8'}),flight(0,'Ravi','IN',{outcome:'abandoned'}),
    flight(905,'Ravi','IN',{delivery:'erased'})]
  const d=localBoard34(rows,{date,mission:'daily',seed:'9',group:'name'})
  assert.deepEqual(d.rows.map(r=>[r.name,r.country,r.average,r.attempts]),[
    ['Ravi','GB',900,1],['ravi','IN',700,1],['Ravi','IN',400,2]])
  assert.equal(d.attempts,10)
  assert.equal(d.best,950)
  assert.equal(d.history.length,1)
  assert.equal(d.group,'name')
  assert.equal(localBoard34(rows,{group:'name',period:'all',mission:'flight-8'}).rows[0].average,400)
})
test('Flag fallback sorts both ways, groups the entire scope before limiting, and counts each flight once',()=>{
  const rows=[flight(910,'A','GB'),...Array.from({length:80},()=>flight(620)),flight(0)]
  const totals=localBoard34(rows,{period:'month',group:'country'}).rows
  assert.deepEqual(totals.map(r=>[r.country,r.total,r.attempts]),[['IN',49600,81],['GB',910,1]])
  assert.equal(totals[0].name,null)
  assert.equal(metric40(totals[0],'country','average'),'612.3')
  assert.equal(localBoard34(rows,{period:'week',group:'country',sort:'average'}).rows[0].country,'GB')
  assert.equal(localBoard34(rows).rows.length,50)
  const names=Array.from({length:65},(_,i)=>flight(200+i,'Pilot'+i))
  const top=localBoard34(names,{group:'name'}).rows
  assert.equal(top.length,50)
  assert.deepEqual([top[0].name,top.at(-1).name],['Pilot64','Pilot15'])
})
test('Private and opt-in zero submissions require specific permission and never claim a returned rank',async t=>{
  const j=journal(),bodies=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    bodies.push(JSON.parse(o.body))
    return Response.json({ok:true,rank:1})
  })
  const zero=flight(0,'Ravi','IN',{post:null,receipt:'a'})
  assert.equal(await j.publish(zero,'Ravi','IN',true),false)
  assert.equal(await j.publish(zero),false)
  assert.equal(await j.publish(zero,'Ravi','IN',false,true),false)
  assert.equal(bodies.length,0)
  assert.equal(await j.publish(zero,'Ravi','IN',true,true),true)
  assert.equal(zero.rank,null)
  assert.equal(bodies[0].averageConsent,true)
  assert.equal(bodies[0].scope,'named')
  assert.equal(bodies[0].countryConsent,undefined)
  assert.equal(await j.publish(zero,'New','GB',true,true),false)
  const anon={...zero,receipt:'b',post:null,delivery:undefined}
  assert.equal(await j.publish(anon,'','',false,false,true),true)
  assert.deepEqual([bodies[1].scope,bodies[1].countryConsent],['stats',true])
  assert.equal(bodies[1].country,undefined)
  assert.equal(bodies[1].name,undefined)
  assert.equal(bodies[1].averageConsent,undefined)
})
test('Automatic sharing respects existing choices and sends a separate country permission only after opt-in',async t=>{
  const j=journal(),bodies=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    bodies.push(JSON.parse(o.body))
    return Response.json({ok:true})
  })
  const c=daily()
  for(const prefs of [{stats:true,board:true},{stats:true,country:true}]){
    await j.change(prefs)
    const f=start(c),session=j.begin(c,f)
    f.done=true;f.crash='Gear up';f.t=3;session.sample()
    await j.send(f.run34)
  }
  assert.equal(bodies[0].countryConsent,undefined)
  assert.equal(bodies[1].countryConsent,true)
  for(const b of bodies){
    assert.deepEqual([b.scope,b.outcome,b.score],['stats','crash',0])
    assert.equal(b.name,undefined)
    assert.equal(b.country,undefined)
  }
})
test('Standalone saves nicknames on-device only and never sends or infers a connection country',async t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{value:{documentElement:{hasAttribute:()=>true}},configurable:true})
  t.after(()=>prior?Object.defineProperty(globalThis,'document',prior):delete globalThis.document)
  const j=journal()
  const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error()})
  const saved=flight(800,'Ravi','IN',{receipt:'local',post:null})
  assert.equal(await j.publish(saved,'Ravi','IN',true),true)
  assert.equal(saved.delivery,'device')
  assert.equal(saved.post.countryConsent,undefined)
  assert.equal((await j.query({group:'name'})).rows[0].name,'Ravi')
  assert.equal((await j.query({group:'country'})).rows[0].country,'IN')
  await j.sync()
  assert.equal(fetch.mock.callCount(),0)
})
test('UI requests the selected group and sort, suppresses zero-only groups, and rejects stale ungrouped responses',async t=>{
  const j=journal(),urls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    urls.push(new URL(url,'https://test.invalid'))
    return Response.json({rules,version:edition,group:'country',rows:[
      {country:'IN',average:550,total:1100,attempts:2},{country:'DE',average:0,total:0,attempts:3}]})
  })
  const d=await j.query({date,mission:'daily',period:'month',seed:9,group:'country',sort:'average'})
  assert.equal(urls[0].searchParams.get('group'),'country')
  assert.equal(urls[0].searchParams.get('sort'),'average')
  assert.equal(urls[0].searchParams.get('seed'),'9')
  assert.equal(d.rows.length,1)
  assert.equal((await j.query({group:'name'})).local,true)
  const html=standings40(d,{group:'country',sort:'average',esc:x=>x,flag:x=>x,nation:x=>x==='IN'?'India':'Germany'})
  assert.match(html,/India/)
  assert.match(html,/550\.0/)
  assert.match(html,/1,100/)
  assert.doesNotMatch(html,/Germany/)
  assert.match(rankingControls40('country','total'),/data-rank40="country" aria-pressed="true"/)
})

