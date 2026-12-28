import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {daily,grade} from './public/flight.js'
import {describe} from './public/runs34.js'
import {runAPI,forwardCountry40} from './functions/runs34.js'
import {gateway} from './functions/guard29.js'
import {onRequest} from './functions/api.js'
import {journalAPI} from './functions/log.js'

const schema=readFileSync('schema.sql','utf8'), date='2026-12-29'
const clock=Date.parse(date+'T12:00Z'),key=i=>i.toString(16).padStart(32,'0')

function lab(t){
  t.mock.method(Date,'now',()=>clock)
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(schema)
  db.exec(schema)
  const sql={exec(q,...args){
    const result=db.prepare(q).all(...args)
    result.toArray=()=>[...result]
    return result
  }}
  let n=0
  async function api(data,region,spoof={}){
    const get=typeof data==='string',del=data?.remove
    const req=new Request('https://example.test/api/runs'+(get?'?'+data:''),{
      method:get?'GET':del?'DELETE':'POST',
      headers:{'CF-Connecting-IP':'test-'+(++n),...(del?{'X-Arc-Erase':del}:{}),...spoof},
      body:get||del?null:JSON.stringify(data),
    })
    const response=await gateway(req,r=>runAPI(
      r.method==='POST'?forwardCountry40(r,{country:region}):r,sql,fn=>{
        db.exec('BEGIN')
        try{const result=fn();db.exec('COMMIT');return result}
        catch(e){db.exec('ROLLBACK');throw e}
      }))
    return {...await response.json(),status:response.status}
  }
  return {db,api,sql}
}
function flight(i,sink=90){
  const c=daily(date)
  const contact={td:300,offset:0,sink,speed:140,bank:0}
  return {...describe(c,clock-60000+i),receipt:key(i),scope:'named',name:'Pilot One',country:'IN',
    consent:true,seconds:115,outcome:'success',score:grade(c,{...contact,stop:c.target}).score,
    m:{gear:1,x:0,z:c.target,ground:true,v:0,contact}}
}
function crash(i){
  return {...flight(i),outcome:'crash',score:0,m:{},averageConsent:true}
}
function stats(row){
  const {consent,averageConsent,country,name,...s}=row
  return {...s,scope:'stats'}
}

test('Nickname averages require named submissions. Zero crashes need separate opt-in, never rank and lower the average',async t=>{
  const {api}=lab(t)
  const winner=flight(1),zero=crash(2)
  assert.equal((await api(winner)).rank,1)
  assert.equal((await api(zero)).rank,null)
  assert.equal((await api(zero)).retry,true)
  assert.equal((await api({...crash(3),name:'Only zeros'})).rank,null)
  assert.equal((await api({...flight(4),country:'US'})).rank,2)
  assert.equal((await api({...stats(flight(5)),scope:'anonymous'})).rank,3)
  assert.equal((await api(stats(crash(6)))).rank,null)
  const board=await api('group=name')
  assert.equal(board.group,'name')
  assert.deepEqual(board.rows,[
    {name:'Pilot One',country:'US',attempts:1,average:1000,total:1000,best:1000},
    {name:'Pilot One',country:'IN',attempts:2,average:500,total:1000,best:1000},
  ])
  assert.doesNotMatch(JSON.stringify(board),/receipt|metrics|countryConsent|nickname|anonymous|Only zeros/i)
  const regular=await api('mission=daily')
  assert.deepEqual(regular.rows.map(r=>r.name),['Pilot One','Pilot One','Anonymous'])
  assert.equal(regular.attempts,6)
  assert.equal(regular.crash,3)
  assert.deepEqual((await api('group=country')).rows,[])
  assert.equal((await api({remove:zero.receipt})).ok,true)
  assert.equal((await api('group=name')).rows[0].average,1000)
})

test('Country totals use only opted-in edge countries. Never use a header, chosen flag, anonymous profile or later location',async t=>{
  const {api,db}=lab(t)
  const named={...flight(1),countryConsent:true}
  const opted=i=>({...stats(flight(i)),countryConsent:true})
  const forged={'CF-IPCountry':'IN','X-Arc-Edge-Country':'IN'}
  assert.equal((await api(named,'GB',forged)).status,200)
  assert.equal((await api(named,'US')).retry,true)
  await api({...opted(2),scope:'anonymous'},'GB',forged)
  await api({...stats(crash(3)),countryConsent:true},'GB')
  await api(opted(4),'US')
  await api({...stats(crash(5)),countryConsent:true},'JP')
  await api(opted(6),undefined,forged)
  await api(opted(7),'XX',forged)
  await api(stats(flight(8)),'IN')
  await api(opted(8),'IN')
  const country=await api('group=country')
  assert.equal(country.group,'country')
  assert.deepEqual(country.rows,[
    {name:null,country:'GB',attempts:3,average:2000/3,total:2000,best:1000},
    {name:null,country:'US',attempts:1,average:1000,total:1000,best:1000},
  ])
  assert.deepEqual((await api('group=country&sort=average')).rows.map(r=>r.country),['US','GB'])
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM runCountries40').get().n,5)
  assert.equal(country.attempts,8)
  assert.doesNotMatch(JSON.stringify(country),/receipt|Pilot One|anonymous|metrics|IN"|nickname|started|stamp/i)
  assert.deepEqual((await api('group=name')).rows.map(r=>r.country),['IN'])
  assert.doesNotMatch(JSON.stringify((await api('')).rows),/GB|US/)
  assert.equal((await api({remove:key(1)})).ok,true)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM runCountries40').get().n,4)
  assert.equal((await api('group=country')).rows[0].total,1000)
  assert.deepEqual((await api('group=name')).rows,[])
})

test('Reject altered crashes, forged location, non-consenting zero attempts, unsafe filters and anonymous-to-name retries',async t=>{
  const {api}=lab(t)
  const zero=crash(1)
  for(const mod of [{consent:false},{averageConsent:false},{averageConsent:undefined},{score:20},{score:null},
    {countryConsent:1},{countryConsent:false},{region:'CA'},{location:'US'},{path:[[0,1,2,3]]},
    {outcome:'abandoned'},{scope:'anonymous'},{seconds:0},{m:{gear:1}},{name:'Anonymous'}]){
    assert.equal((await api({...zero,...mod})).status,400,JSON.stringify(mod))
  }
  assert.equal((await api({...stats(zero),country:'GB',countryConsent:true})).status,400)
  assert.equal((await api({...flight(2),averageConsent:true})).status,400)
  assert.equal((await api(stats(zero))).status,200)
  assert.equal((await api(zero)).status,409)
  for(const bad of ['group=receipt','group=name&sort=total','group=country&sort=oops','group=name&group=country','group=name&pilot=2'])
    assert.equal((await api(bad)).status,400)
  assert.deepEqual((await api('group=name')).rows,[])
})

test('Both group modes apply mission, period, version and seed before aggregation and before top 50',async t=>{
  const {db,api}=lab(t)
  for(let i=1;i<=57;i++)assert.equal((await api({...flight(i),countryConsent:true},'DE')).status,200)
  const r=flight(1)
  assert.equal((await api('')).rows.length,50)
  for(const group of ['name','country']){
    const q='group='+group
    assert.equal((await api(q)).rows[0].attempts,57)
    assert.deepEqual((await api(q+'&mission=flight-0')).rows,[])
    assert.deepEqual((await api(q+'&seed='+(r.seed+1))).rows,[])
  }
  db.exec("UPDATE runs34 SET version=99 WHERE rowid=2;UPDATE runs34 SET rules='retired' WHERE rowid=3;UPDATE runs34 SET day='2026-12-28' WHERE rowid=4")
  for(const group of ['name','country']){
    const q='group='+group+'&mission='+r.id+'&seed='+r.seed
    assert.equal((await api(q)).rows[0].attempts,54)
    for(const period of ['week','month','all'])assert.equal((await api(q+'&period='+period)).rows[0].attempts,55)
  }
})

test('Legacy daily and period rankings exclude 0 scores and crash rows, including malformed historical scores',async t=>{
  const {db,sql}=lab(t)
  const insert=db.prepare('INSERT INTO flights VALUES (?,?,?,?,?,?,?,?,?)')
  for(const [i,p,s,crash] of [[1,1,0,1],[2,2,0,0],[3,3,750,0],[4,3,900,1]])
    insert.run(date,key(i),key(p),'Hidden','IN',s,crash,clock,'legacy')
  const env={DB:{
    prepare(query){return {bind(...args){return {all:()=>({results:db.prepare(query).all(...args)})}}}},
    batch:list=>list.map(s=>s.all()),
  }}
  const headers={'X-Arc-Pilot':key(1)}
  const today=await onRequest({request:new Request('https://local/api?date='+date,{headers}),env})
  const long=await journalAPI(new Request('https://local/api/log?view=rank&period=month',{headers}),sql)
  const history=await (await journalAPI(new Request('https://local/api/log?view=radar'),sql)).json()
  assert.equal(history.totals.points,750)
  assert.equal(history.totals.best,750)
  assert.equal(history.breakdown[0].best,750)
  assert.ok(history.rows.filter(r=>r.outcome==='failure').every(r=>r.score===0))
  for(const res of [today,long]){
    const board=await res.json()
    assert.equal(board.rank,0)
    assert.deepEqual(board.rows.map(r=>r.score),[750])
    assert.doesNotMatch(JSON.stringify(board.rows),/Hidden/)
  }
})
