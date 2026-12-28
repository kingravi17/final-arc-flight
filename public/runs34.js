import {qualificationReport,carrierGrade} from './carrier.js'
import {grade,measure} from './flight.js'
import {missions,evaluate} from './missions.js'
import {byCode,getScore,missionScore} from './records.js'
import {sortieFlight,sortieReport} from './sorties26.js'
import {report27} from './checkride27.js'

// A rules revision is independent of the app build number. Never pool different
// score definitions or the IDs of two different drills in the same ranking.
export const rules='manual-gear-1'
export const edition=1
export const scenarios=['wave','reject','tower','glide','turn','drop','scan','gear','engine','brakes','flaps','reserve','energy','hudson']
const scoredMission=r=>!/^(practice-|drill-|flare$|route-|real-|departure-|takeoff-)/.test(r.id)
export const rankable=r=>r.outcome==='success'&&Number.isInteger(r.score)&&r.score>0&&r.score<=1000&&scoredMission(r)
export const averageEligible=r=>rankable(r)||(r.score===0&&['crash','failure','success'].includes(r.outcome)&&scoredMission(r))
const missionId=m=>'flight-'+m.index
export function label(id){
  if(id.startsWith('flight-'))return missions[+id.slice(7)]?.name || id
  if(id.startsWith('daily-'))return 'Daily · '+(byCode[id.slice(6)]?.city||id.slice(6))
  const [type,airport,dest]=id.split('-')
  if(type==='drill')return 'Deck drill · '+id.slice(6)
  if(id==='flare')return 'Flare drill'
  if(type==='route')return airport+' → '+dest
  if(['practice','takeoff','real','departure'].includes(type))
    return ({practice:'Landing',takeoff:'Takeoff',real:'Realistic landing',departure:'Realistic departure'})[type]+' · '+airport
  if(type==='energy')return 'Daily checkride'
  if(scenarios.includes(type))return sortieFlight(type).sortie.name+(airport==='check'?' · Check':airport==='draw'?' · Surprise':'')
  return id
}
export function describe(c,stamp=Date.now()){
  const airport=(c.route?.from||c.a).id,dest=c.route?.to.id||''
  const date=c.sortie?.goAround?new Date(c.seed*86400000).toISOString().slice(0,10):(!c.practice||c.sortie?.id==='energy')&&c.date?c.date:new Date(stamp).toISOString().slice(0,10)
  const id=c.flareDrill?'flare':c.deckDrill?'drill-'+c.mission.index+'-'+c.deckDrill.stage:
    c.sortie?c.sortie.id+(c.check32?.plan?'-draw':c.check32?'-check':''):
    c.mission?missionId(c.mission):c.route?'route-'+airport+'-'+dest:
    c.real?(c.takeoff?'departure-':'real-')+airport:c.takeoff?'takeoff-'+airport:
    c.practice?'practice-'+airport:'daily-'+airport
  const seed=(c.check32?.plan?.seed??c.seed??0)>>>0
  return {id,version:edition,rules,date,stamp,airport,dest,seed,craft:c.aircraft??0}
}
export function classify(c,f){
  if(!f.done)return {outcome:'abandoned',score:null}
  if(f.crash||f.failed){
    const physical=f.crash&&!/missed|time|incomplete|abort|gate|corridor|objective|late|bolter/i.test(f.crash)
    return {outcome:physical?'crash':'failure',score:0}
  }
  if(c.flareDrill)return {outcome:f.ground&&f.contact&&!f.bounce?'success':'failure',score:null}
  if(c.sortie){
    const report=c.sortie.id==='energy'?report27(c,f):sortieReport(c,f)
    return {outcome:report.ok?'success':'failure',score:report.score}
  }
  if(c.mission){
    const ok=evaluate(c,f)
    return {outcome:ok?'success':'failure',score:!ok?0:c.deckDrill?.qualification?qualificationReport(c,f).score:c.deckDrill?carrierGrade(f).score:missionScore(c,f)}
  }
  if(!c.practice&&c.date&&!c.route&&!c.real&&!c.takeoff)
    return {outcome:'success',score:grade(c,measure(f)).score}
  const row={mode:c.route?'route':c.real?'realistic':c.takeoff?'takeoff':'practice',
    craft:c.aircraft||0,outcome:'success',airport:c.a.id,dest:c.route?.to.id,m:f}
  return {outcome:'success',score:getScore(row)}
}
const fields='x z h v gear ground groundSpeed power roll heading drift liftoff stalled peakPitch passed ringOffsets abortNow handFinal wire hook lock32 drift32 engineAt32 rightOut32 rejectAt32 rejectDelay32 skid32 slipRate32 armedAt33 engage33 stow33 cutout33 gate33 gateSpeed33 gateError33 respond26 bank26 call34 response34 low34 arrest34 track34 callHeight34 callSpeed34'.split(' ')
const pick=(source,keys)=>Object.fromEntries(keys.filter(k=>source[k]!=null).map(k=>[k,source[k]]))
export function telemetry(f){
  const m=pick(f,fields)
  if(f.joined||'hookGate28' in f||'pullWork' in f||'lift28' in f)Object.assign(m,pick(f,'clearance vs escaped28 early28 signal28 full28 lift28 stern28 hookAtContact bolter hookGate28 pullWork bankWork'.split(' ')))
  if(f.river42||f.entry42!=null)Object.assign(m,pick(f,['entry42','course42','touch']))
  if(f.contact)m.contact=pick(f.contact,['td','offset','sink','bank','speed'])
  if(f.ringPasses)m.ringPasses=f.ringPasses.map(g=>pick(g,['distance','dx','dy','scan','bank']))
  if(f.package26)m.package26=pick(f.package26,'x z h wind head vt tau vx vz vs t when'.split(' '))
  if(f.gate27)m.gate27=pick(f.gate27,['speed','error','ok','corrected'])
  return m
}
export function makeRun(header,c,f){
  const {outcome,score}=classify(c,f)
  return {...header,outcome,score,seconds:Math.round((f.t-(f.joined||0))*1000)/1000,
    m:outcome==='success'||(c.sortie?.id==='energy' && score)?telemetry(f):{}}
}
export function totals(rows){
  const t={attempts:0,success:0,failure:0,crash:0,abandoned:0,active:0,seconds:0,best:null}
  for(const r of rows){
    t.attempts++
    t[r.outcome]++
    t.seconds+=r.seconds
    if(r.outcome==='success'&&r.score>0)t.best=Math.max(t.best||0,r.score)
  }
  return t
}
export function rates(t) {
  const resolved=t.success+t.failure+t.crash
  const percent=n=>resolved?(n*100/resolved).toFixed(1)+'%':'—'
  return {resolved,success:percent(t.success),failure:percent(t.failure+t.crash)}
}
