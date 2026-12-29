import {readBounded} from './guard29.js'
import {day,daily,grade} from '../public/flight.js'
import {missionScore,byCode,getScore,validDay,bounds} from '../public/records.js'
import {carrierGrade,qualificationReport} from '../public/carrier.js'
import {missions,dispatch,evaluate,deckPractice} from '../public/missions.js'
import {validHudson} from '../public/hudson42.js'
import {sortieFlight,sortieReport,validDrop34} from '../public/sorties26.js'
import {checkLeg,surprise} from '../public/emergencyExam32.js'
import {checkride,energyGate27,report27} from '../public/checkride27.js'
import {codes} from '../public/board.js'
import {validGoAround} from '../public/goaround34.js'
import {scenarios,rules,edition,telemetry,rankable,averageEligible} from '../public/runs34.js'
const response=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'no-store'}})
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k))
const between=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
const receipt=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
const integer=(n,a,b)=>Number.isInteger(n)&&between(n,a,b)
const ensure=x=>{if(!x)throw new RangeError('Invalid run')}
const canonical=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
const onlyNumbers=o=>typeof o==='boolean'||between(o,-5e7,5e7)||
  !!o&&typeof o==='object'&&Object.values(o).every(onlyNumbers)

// No pilot identifier or path is required. Unknown keys, arbitrary text and
// nested metadata are rejected. The board sees only explicitly public rows.
function course(b){
  const {id,airport,dest,date,craft,seed}=b
  ensure(typeof id==='string'&&/^[a-z0-9-]{1,48}$/i.test(id))
  ensure(typeof airport==='string'&&Object.hasOwn(byCode,airport)&&typeof dest==='string'&&(!dest||Object.hasOwn(byCode,dest)))
  ensure(integer(craft,0,3)&&integer(seed,0,4294967295))
  const [kind,index,stage]=id.split('-')
  if(kind==='daily'||kind==='energy'){
    const c=kind==='daily'?daily(date):checkride(date)
    ensure(id===(kind==='daily'?'daily-'+airport:'energy')&&airport===c.a.id&&seed===c.seed&&craft===0&&!dest)
    return c
  }
  if(kind==='flight'||kind==='drill'){
    const m=missions[+index]
    ensure(m&&String(m.index)===index&&m.id===airport&&dest===(m.options.to||'')&&(craft===3)===!!m.options.carrier)
    ensure(kind==='flight'?id==='flight-'+index:!!m.options.carrier&&['line','hook','direct','final','foul','bolter'].includes(stage)&&id==='drill-'+index+'-'+stage)
    const c=kind==='drill'?deckPractice(m,false,stage):dispatch(m,craft,false)
    ensure(c.seed===seed)
    if(c.route)c.target=Math.min(1600,c.route.to.len-180)
    return c
  }
  if(scenarios.includes(kind)){
    const plan=index==='draw'?surprise(seed):null
    let c
    if(index){
      const i=(plan?.order||['gear','engine','brakes']).indexOf(kind)
      ensure(i>=0&&['draw','check'].includes(index)&&id===kind+'-'+index)
      c=checkLeg(Array(i),false,plan)
    }else{
      ensure(id===kind)
      c=sortieFlight(kind,false,seed)
    }
    ensure(airport===c.a.id&&!dest&&craft===(c.aircraft??0)&&(plan||seed===c.seed))
    if(c.sortie.goAround)ensure(seed===Date.parse(date)/86400000)
    return c
  }
  ensure(craft<3&&airport!=='CV7')
  if(kind==='route')ensure(dest&&airport!==dest&&dest!=='CV7'&&id==='route-'+airport+'-'+dest)
  else ensure(!dest&&(id==='flare'||(['practice','takeoff','real','departure'].includes(kind)&&id===kind+'-'+airport)))
  return {a:byCode[dest||airport],takeoff:kind==='takeoff'||kind==='departure'}
}
import {width44} from '../public/runways44.js'
function landed(f,a,deck=false){
  const edge=deck?26:Math.max(26,width44(a)/2+.01)
  const m=f.contact
  ensure(m&&f.ground===true&&f.v===0&&f.gear>=1-1e-8&&
    between(m.td,deck?-50:0,a.len)&&between(m.offset,-edge,edge)&&between(m.sink,0,deck?1900:1050)&&
    between(m.speed,65,260)&&between(m.bank,0,deck?25:15)&&between(f.z,m.td-1,a.len+2))
}
function result(b,c) {
  const f={...b.m,t:b.seconds,done:true,cleared26:true}
  const kind=b.id.split('-')[0], a=c.a
  ensure(b.seconds>0&&between(f.gear,0,1)&&between(f.x,-5e7,5e7)&&between(f.z,-5e7,5e7)&&between(f.v,0,1100))
  if(kind==='flare')return null
  if(kind==='drill'){
    ensure(evaluate(c,f))
    if(c.deckDrill.qualification)return qualificationReport(c,f).score
    ensure(f.contact&&f.hook&&integer(f.wire,1,4))
    return carrierGrade(f).score
  }
  if(kind==='daily'){
    landed(f,a)
    const m=f.contact,d=f.z-m.td,scale=Math.exp((a.elev*.3048)/19400)
    ensure(b.seconds>=40&&m.speed>=114&&m.speed<=215&&Math.abs(m.offset)<=Math.max(25,width44(a)/2)&&
      b.seconds>=(4550+m.td)/(115*scale)+d/(.51444*m.speed*scale+4)&&
      d>(m.speed-c.head-3)**2*(c.wet?.042:.035)&&d<m.speed**2*.26)
    return grade(c,{...m,stop:f.z}).score
  }
  if(kind==='flight'){
    ensure(evaluate(c,f)&&b.seconds>=3)
    if(c.gates)ensure(b.seconds>12&&Array.isArray(f.ringOffsets)&&f.ringOffsets.length===3&&f.ringOffsets.every((d,i)=>between(d,0,c.gates[i].radius)))
    else if(c.abort)ensure(f.abortNow===true&&between(f.drift,0,Math.max(25,width44(a)/2))&&between(f.z,100,1050)&&between(f.groundSpeed,0,.5))
    else if(c.mission.type==='Takeoff')ensure(b.seconds>=10&&between(f.h,152,170)&&between(f.liftoff,100,a.len)&&between(f.drift,0,Math.max(25,width44(a)/2))&&between(f.v,65,330))
    else{
      landed(f,c.route?.to||a,c.carrier)
      ensure(b.seconds>=(c.carrier?8:30))
      if(c.carrier)ensure(f.hook===true&&integer(f.wire,1,4))
    }
    return missionScore(c,f)
  }
  if(c.sortie){
    ensure(b.seconds>5)
    if(c.hudson)ensure(validHudson(f))
    else if(c.sortie.goAround)ensure(validGoAround(c,f))
    else if(['glide','reserve','gear','brakes','flaps','energy'].includes(kind)){
      landed(f,a)
      if(kind==='energy'){
        if(f.gate27)f.gate27=energyGate27(f.gate27.speed,f.gate27.error,f.gate27.corrected===true)
        const rpt=report27(c,f)
        ensure(rpt.ok===(b.outcome==='success'))
        return rpt.score
      }
      if(kind!=='glide')ensure(f.z<=c.target+1)
      if(kind==='gear')ensure(between(f.lock32,200,1600)&&Math.abs(f.contact.offset)<=16)
      if(kind==='brakes')ensure(between(f.skid32,0,3))
      if(kind==='flaps')ensure(f.gate33===true&&between(f.gateSpeed33,146,154)&&between(f.gateError33,-30,30))
      if(kind==='reserve')ensure(f.engage33==null||between(f.engage33,0,b.seconds))
    }else if(kind==='engine'){
      ensure(between(f.drift32,0,24))
      if(c.sortie.initial.rejectSpeed32)ensure(between(f.rejectAt32,1,b.seconds)&&between(f.rejectDelay32,0,b.seconds)&&f.z<=1320&&f.groundSpeed<.5)
      else ensure(between(f.h,152,160)&&f.engineAt32>0&&Math.abs(f.roll)<12)
    }else if(kind==='wave'||kind==='scan'){
      ensure(f.ringPasses?.length===(kind==='wave'?1:3)&&f.ringPasses.every((g,i)=>between(g.distance,0,c.gates[i].radius)&&between(g.bank,0,90)&&
        Math.abs(Math.hypot(g.dx,g.dy)-g.distance)<.001&&(kind!=='scan'||g.scan>=3)))
      if(kind==='wave')ensure(between(f.respond26,0,b.seconds)&&f.h>=152)
    }else if(kind==='turn')ensure(between(f.h,152.4,160)&&between(f.heading,10,30)&&Math.abs(f.roll)<12&&between(f.liftoff,10,a.len))
    else if(kind==='drop')ensure(between(f.bank26,0,90)&&validDrop34(f.package26,b.seconds))
    const rpt=sortieReport(c,f)
    ensure(rpt.ok)
    return rpt.score
  }
  if(c.takeoff)ensure(f.h>=150&&between(f.v,50,500))
  else landed(f,a)
  return getScore({...b,mode:c.takeoff?'takeoff':'practice',m:f})
}

export function validRun(b,now=Date.now()){
  try{
    ensure(exact(b,'receipt rules version id seed date stamp airport dest craft outcome seconds score m scope name country consent averageConsent countryConsent path'.split(' ')))
    ensure(receipt(b.receipt)&&b.rules===rules&&b.version===edition&&validDay(b.date)&&
      integer(b.stamp,Date.parse(b.date),Math.min(now+60000,Date.parse(b.date)+
        (b.scope==='stats'&&['energy','tower','reject'].includes(b.id)?172799999:86399999))))
    ensure(['stats','anonymous','named'].includes(b.scope))
    if(b.scope==='named')ensure(b.consent===true&&typeof b.name==='string'&&/^[\p{L}\d][\p{L}\p{M}\d ._'-]{0,17}$/u.test(b.name)&&b.name.trim()===b.name&&codes.includes(b.country)&&!/^anonymous$/i.test(b.name))
    else ensure(!['name','country','consent'].some(k=>Object.hasOwn(b,k)))
    if(b.path!==undefined){
      let prior=-1
      ensure(b.scope!=='named'&&Array.isArray(b.path)&&b.path.length<=128&&b.path.every(p=>{
        if(!(Array.isArray(p)&&p.length===4&&p.every(n=>between(n,-5e7,5e7))&&p[0]>prior&&p[0]<=b.seconds+.01))return false
        prior=p[0]; return true
      }))
    }
    const c=course(b)
    ensure(['success','failure','crash','abandoned'].includes(b.outcome)&&between(b.seconds,0,400000))
    ensure(exact(b.m,Object.keys(telemetry(b.m)))&&onlyNumbers(b.m)&&canonical(b.m)===canonical(telemetry(b.m))&&
      Object.entries(b.m).every(([k,v])=>['contact','ringPasses','ringOffsets','gate27','package26'].includes(k)||typeof v==='number'||typeof v==='boolean'))
    for(const key of ['contact','package26','gate27']){
      const meta=b.m[key]
      if(meta!==undefined)ensure(Object.values(meta).every(n=>typeof n==='number'||typeof n==='boolean'))
    }
    if(b.m.ringPasses)ensure(b.m.ringPasses.length<=3&&b.m.ringPasses.every(g=>Object.values(g).every(n=>typeof n==='number'||typeof n==='boolean')))
    if(b.m.ringOffsets)ensure(Array.isArray(b.m.ringOffsets)&&b.m.ringOffsets.length<=3&&b.m.ringOffsets.every(Number.isFinite))
    const scored=b.outcome==='success'||(b.id==='energy'&&b.outcome==='failure'&&b.score>0)
    // Sharing a zero on the nickname average and contributing to the
    // location total are independent choices. Neither grants an individual rank.
    if(b.outcome==='crash')ensure(b.score===0)
    if(b.scope==='named'&&b.score===0)
      ensure(b.averageConsent===true&&averageEligible(b)&&b.seconds>0)
    else {
      ensure(!Object.hasOwn(b,'averageConsent'))
      if(b.scope!=='stats')ensure(rankable(b))
    }
    if(Object.hasOwn(b,'countryConsent'))
      ensure(b.countryConsent===true&&averageEligible(b)&&b.seconds>0)
    if(!scored)return Object.keys(b.m).length===0&&(b.outcome==='abandoned'?b.score===null:b.score===0||(b.id==='flare'||b.id.startsWith('drill-'))&&b.score===null)
    return (b.score===null||integer(b.score,0,1000))&&result(b,c)===b.score
  }catch{return false}
}


// The anonymous store has no persistent client identifier. A transient rate
// bucket lives only inside the Worker, never in SQLite or the exported stats.
let buckets=new Map(),minute=0
function limited(request){
  const tick=Math.floor(Date.now()/60000)
  if(minute!==tick){buckets.clear();minute=tick}
  const k=request.headers.get('CF-Connecting-IP')||'local'
  const n=buckets.get(k)||0
  if(!n&&buckets.size>=8192)return true
  buckets.set(k,n+1)
  return n>=60
}
const measures=`COUNT(*) attempts, COALESCE(SUM(seconds),0) seconds,
 COALESCE(SUM(outcome='success'),0) success, COALESCE(SUM(outcome='failure'),0) failure,
 COALESCE(SUM(outcome='crash'),0) crash, COALESCE(SUM(outcome='abandoned'),0) abandoned,
 MAX(CASE WHEN outcome='success' AND score>0 THEN score END) best`
const fields='receipt,rules,version,mission,seed,day,started,airport,dest,craft,outcome,seconds,score,metrics,published,nickname,country,path'
function stored(b){
  return [b.receipt,rules,edition,b.id,b.seed,b.date,b.stamp,b.airport,b.dest,b.craft,b.outcome,b.seconds,b.score,
    canonical(b.m),Number(b.scope!=='stats'),b.name??null,b.country??null,b.path?JSON.stringify(b.path):null]
}
// gateway() has already constructed a mutable bounded POST request. Only
// the original Worker's platform metadata supplies a country. Never trust a
// country header from the browser, a client-supplied location, or a named flag.
const regionHeader='X-Arc-Edge-Country'
export function forwardCountry40(bounded,cf){
  bounded.headers.delete(regionHeader)
  if(codes.includes(cf?.country))bounded.headers.set(regionHeader,cf.country)
  return bounded
}
function groupedBoard(all,filter,args,country,byTotal){
  // Both groupings use the full requested scope, before the top-50 limit.
  // Only the country board joins location data. Never return a receipt,
  // timestamps, or a mapping between public names and edge countries.
  const key=country?'location.country':'r.country'
  const label=country?'NULL':'r.nickname'
  const fields=country?'receipt':'nickname,country'
  const named=country?'':" AND published=1 AND nickname IS NOT NULL AND country IS NOT NULL"
  return all(`SELECT ${label} AS name,${key} AS country,
     AVG(points) AS average,SUM(points) AS total,COUNT(*) AS attempts,MAX(points) AS best
     FROM (SELECT ${fields},CASE WHEN outcome='success' THEN score ELSE 0 END AS points
       ${filter}${named} AND ((outcome='success' AND score BETWEEN 0 AND 1000)
          OR outcome='crash' OR (outcome='failure' AND score=0))) AS r
     ${country?'JOIN runCountries40 AS location ON location.receipt=r.receipt':''}
     GROUP BY ${country?key:'r.nickname,r.country'}
     HAVING MAX(points)>0
     ORDER BY ${byTotal?'total DESC,':''}average DESC,best DESC,attempts DESC,name,country
     LIMIT 50`,...args)
}
function fetchBoard(q,all){
  const date=q.get('date')||day(),period=q.get('period')||'day',id=q.get('mission')||''
  if(!validDay(date)||!['day','week','month','all'].includes(period)||!/^[a-zA-Z0-9-]{0,48}$/.test(id)||
    (q.has('seed')&&!/^\d{1,10}$/.test(q.get('seed'))))return response({error:'Invalid query'},400)
  const group=q.get('group')??'runs',sort=q.get('sort')??'total'
  if(!['runs','country','name'].includes(group)||!['average','total'].includes(sort)||
    (q.has('sort')&&group!=='country'))return response({error:'Invalid ranking'},400)
  const where=['rules=? AND version=? AND day BETWEEN ? AND ?'],args=[rules,edition,...bounds(period,date)]
  if(id==='daily')where.push("mission LIKE 'daily-%'")
  else if(id){where.push('mission=?');args.push(id)}
  if(q.has('seed')){where.push('seed=?');args.push(+q.get('seed'))}
  const filter=' FROM runs34 WHERE '+where.join(' AND ')
  if(q.get('view')==='radar'){
    if(period!=='day')return response({error:'Select one day'},400)
    const paths=all("SELECT mission AS id,airport,dest,craft,seconds,CASE WHEN outcome='crash' THEN 0 ELSE score END AS score,outcome,path"+filter+
      ' AND path IS NOT NULL AND nickname IS NULL ORDER BY started DESC LIMIT 300',...args)
    return response({paths:paths.map(p=>({...p,path:JSON.parse(p.path)}))})
  }
  const totals=all('SELECT '+measures+filter,...args)[0]
  const rows=group!=='runs'?groupedBoard(all,filter,args,group==='country',group==='country'&&sort==='total'):
    all("SELECT COALESCE(nickname,'Anonymous') AS name,country,score,seconds,day AS date,mission AS id"+filter+
    ' AND published=1 AND outcome=\'success\' AND score>0 ORDER BY score DESC,seconds,started,rowid LIMIT 50',...args)
  const history=all('SELECT mission AS id,day AS date,seed,'+measures+filter+
    ' GROUP BY mission,day,seed ORDER BY day DESC,attempts DESC LIMIT 120',...args)
  const catalog=all('SELECT DISTINCT mission AS id FROM runs34 WHERE rules=? AND version=? ORDER BY mission',rules,edition)
  return response({rules,version:edition,...totals,rows,history,...(group==='runs'?{}:{group}),catalog:catalog.map(r=>r.id)})
}
export async function runAPI(request,sql,atomic=fn=>fn()){
  const all=(q,...args)=>sql.exec(q,...args).toArray()
  const q=new URL(request.url).searchParams
  if(request.headers.has('X-Arc-Pilot')||[...q.keys()].some(k=>!['date','period','mission','view','seed','group','sort'].includes(k)||q.getAll(k).length>1)||
    (request.method!=='GET'&&(q.has('group')||q.has('sort'))))
    return response({error:'Unexpected identifier'},400)
  if(request.method==='GET')return fetchBoard(q,all)
  if(request.method==='DELETE'){
    const key=request.headers.get('X-Arc-Erase')
    if(!receipt(key))return response({error:'Invalid receipt'},400)
    return atomic(()=>{
      all('DELETE FROM runCountries40 WHERE receipt=?',key)
      all('DELETE FROM runs34 WHERE receipt=?',key)
      return response({ok:true})
    })
  }
  if(request.method!=='POST')return response({},405)
  if(limited(request))return response({error:'Wait a minute'},429)
  let b
  try{
    const bytes=await readBounded(request,14000)
    if(!bytes)return response({},413)
    b=JSON.parse(new TextDecoder().decode(bytes))
  }catch{return response({},400)}
  if(!validRun(b))return response({error:'Check mission, flight data or date'},400)
  const row=stored(b)
  return atomic(()=>{
    const prior=all('SELECT '+fields+' FROM runs34 WHERE receipt=?',b.receipt)[0]
    if(prior){
      if(!fields.split(',').every((k,i)=>prior[k]===row[i]))return response({error:'Run already recorded'},409)
    }else{
      // Records can arrive after a UTC rollover. Only the current event accepts
      // new public scores. Never move a result to a different event or date.
      if(b.scope!=='stats'&&b.date!==day())return response({error:'Board closed'},410)
      all('INSERT INTO runs34 ('+fields+') VALUES ('+row.map(()=>'?').join(',')+')',...row)
      // Consent applies to this initial write only. A retry, even from a
      // different location, cannot attach a country to an existing flight.
      const location=request.headers.get(regionHeader)
      if(b.countryConsent===true&&codes.includes(location))
        all('INSERT INTO runCountries40(receipt,country) VALUES (?,?)',b.receipt,location)
    }
    const rank=b.scope==='stats'||!rankable(b)?null:all(`SELECT COUNT(*)+1 rank FROM runs34
      WHERE rules=? AND version=? AND mission=? AND day=? AND published=1 AND outcome='success' AND score>0 AND
      (score>? OR (score=? AND (seconds<? OR (seconds=? AND (started<? OR
       (started=? AND rowid<(SELECT rowid FROM runs34 WHERE receipt=?)))))))`,
      rules,edition,b.id,b.date,b.score,b.score,b.seconds,b.seconds,b.stamp,b.stamp,b.receipt)[0].rank
    return response({ok:true,rank,retry:!!prior})
  })
}
