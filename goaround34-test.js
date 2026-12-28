import test from 'node:test'
import assert from 'node:assert/strict'
import {validGoAround} from './public/goaround34.js'
import {start,step} from './public/flight.js'
import {warning} from './public/alerts.js'
import {sortieFlight,sortieReport,flightOps} from './public/sorties26.js'
import {loadSite} from './public/geography.js'

const sites={}
for(const id of ['tower','reject','wave','glide'])sites[id]=await loadSite(sortieFlight(id).a)

// Follow the actual HUD, allowing reaction time. W travels at 30% per
// second, while tapping the top of the touch slider sets max instantly.
function fly(id,delay=0,touch=false,seed=0,omit='',sample=6){
 const c=sortieFlight(id,touch,seed)
 c.geo=sites[id]
 const f=start(c), u={x:0,y:0,gear:f.gear,flaps:f.flaps,throttle:f.power,brake:false}
 const changes=[],queue=[],tape=[]
 let thrust=false,last=''
 for(let i=0; i<60*120&&!f.done; i++){
   if(i%sample===0){
     const alarm=warning(c,f)
     const ui={airPrompt:alarm}
     c.sortie.hud(c,f,(key,value)=>ui[key]=value,alarm,!touch)
     const cmd=ui.airPrompt
     if(last!==cmd){

       changes.push(cmd)
       last=cmd
     }
     queue.push({i:i+Math.round(60*delay),cmd})
   }
   if(queue.length && queue[0].i<=i){
     const cmd=queue.shift().cmd
     if(/TAP GEAR|GEAR DOWN/.test(cmd)&&omit!=='gear')u.gear=f.selectedGear=1
     thrust=/FULL POWER/.test(cmd)&&omit!=='thrust'
     u.y=/PULL DOWN/.test(cmd)&&(!f.call34||omit!=='stick')?1:0
     u.x=cmd.includes('RIGHT')?1:cmd.includes('LEFT')?-1:0
     u.brake=/BRAKE/.test(cmd)||omit==='brake'&&f.rolling
   }
   if(thrust||omit==='premature')u.throttle=Math.min(100,u.throttle+(touch?100:.5))
   if(omit==='retract' && f.h>12 && (f.liftoff||f.arrest34))u.gear=f.selectedGear=0
   f.lever=u.throttle
   f.stickY=u.y
   step(f,c,u,1/60)
   if(i%6===0||f.done)tape.push({...f})
 }
 const report=sortieReport(c,f)

 return {f,c,report,changes,tape}
}

const ids=['tower','reject']

test('Both dispatches are seeded, retryable, manual gear approaches',()=>{
  const stations=new Set()
  for(const id of ids){
    for(let seed=0;seed<32;seed++){
      const a=sortieFlight(id,true,seed), b=sortieFlight(id,false,seed)
      assert.equal(a.seed,seed)
      for(const key of ['seed','head','cross','callStation34'])assert.equal(a[key],b[key])
      if(id==='tower'){
        assert.ok(a.callStation34>=-1470 && a.callStation34<=-920)
        stations.add(a.callStation34)
      }
      const f=start(a)
      assert.equal(f.gear,0)
      assert.equal(f.power,48)
    }
  }
  assert.ok(stations.size>20)
  for(const id of ['wave','glide'])assert.equal(start(sortieFlight(id)).gear,0)
})

for(const id of ids){
 test(id+' accepts touch and keyboard inputs across varied response times and winds',()=>{
  for(const seed of [0,6,13,27])for(const touch of [false,true])for(const delay of [0,.3,.55,.8]){
    const {c,f,changes,tape,report}=fly(id,delay,touch,seed)
    assert.equal(changes[0],touch?'TAP GEAR':'GEAR DOWN · G')
    assert.ok(changes.some(cmd=>/FULL POWER/.test(cmd)))
    assert.ok(changes.some(cmd=>/PULL DOWN/.test(cmd)))
    assert.ok(f.done && report.ok,JSON.stringify({seed,touch,delay,reason:f.failed||f.crash}))
    assert.ok(report.score>=500 && report.score<=1000)
    assert.equal(report.rows.reduce((sum,r)=>sum+r.max,0),1000)
    assert.equal(report.rows.reduce((sum,r)=>sum+r.score,0),report.score)
    assert.ok(f.h>=152.4 && f.vs>0 && f.track34<=45 && f.power>=80)
    assert.ok(f.response34>=delay && f.response34<=6)
    const highlight=c.sortie.highlight(tape)
    assert.ok(highlight.index>0 && highlight.index<tape.length-1)
    assert.equal(highlight.label,id==='tower'?'Tower call':'Touch and go')
    if(id==='tower'){
      assert.ok(!f.contact && !f.liftoff)
      assert.ok(f.call34>16 && f.call34<27)
      assert.ok(f.arrest34>f.response34 && f.low34<=f.callHeight34)
    }else{
      assert.ok(f.contact.td<=700 && f.liftoff>f.contact.td)
      assert.ok(tape.some(frame=>frame.rolling && frame.contact && !frame.ground))
    }
    const summary=Object.fromEntries(('t heading power contact liftoff roll x z h v gear ground call34 response34 '+
      'track34 arrest34 low34 callHeight34 callSpeed34').split(' ').map(key=>[key,f[key]]))
    assert.ok(validGoAround(c,JSON.parse(JSON.stringify(summary))))
    const recalculated=sortieReport(c,{...summary,done:true,cleared26:true})
    assert.equal(recalculated.score,report.score)
  }
 })
 test(id+' permits gear retraction in the positive climb',()=>{
   const {f,c,report,tape}=fly(id,.3,true,2,'retract')
   assert.ok(report.ok && validGoAround(c,f))
   assert.ok(tape.some(frame=>frame.call34 && frame.gear>.99))
   assert.equal(f.gear,0)
 })
 test(id+' rejects impossible summaries and timing',()=>{
    const {c,f}=fly(id,.3,true,2)
    assert.ok(validGoAround(c,f))
    for(const delta of [{response34:7},{response34:null},{t:999999},{power:79},{heading:15},{ground:true},
       {x:50},{track34:0,x:3},{call34:f.t},{v:NaN},{h:80},{roll:-13},{callSpeed34:-1},
       ...(id==='tower'?[{low34:f.callHeight34+4},{arrest34:0},{contact:{td:5}},{callHeight34:0}]:
         [{gear:-1},{liftoff:f.contact.td-10},{contact:null},{contact:{...f.contact,td:720}},{low34:1}])]){
      assert.equal(validGoAround(c,{...f,...delta}),false,JSON.stringify(delta))
    }
 })
}

test('Mistakes result in specific debriefs and no points',()=>{
  const misses={
    tower:{gear:'Gear not locked at call',thrust:'Power response missed',stick:'Pitch input missed',premature:'Unstable before call'},
    reject:{gear:'Gear not locked on final',thrust:'Power response missed',stick:'Rotation missed',premature:'Power before contact',brake:'Braked on touch and go'}
  }
  for(const id of ids)for(const [mistake,message] of Object.entries(misses[id])){
    const {f,report}=fly(id,.3,true,2,mistake)
    assert.equal(f.failed,message)
    assert.ok(f.done && !report.ok && report.tip)
    assert.equal(report.score,0)
  }
})

test('Operation cards, camera selector and retries retain the dispatch and use separate bests',()=>{
  const prior=globalThis.document,dom={},saved=new Map()
  globalThis.document={querySelector:id=>dom[id]??={}}
  try{
    let html,launched
    const menu=flightOps(s=>html=s,c=>launched=c,k=>saved.get(k),(k,v)=>saved.set(k,v))
    for(const id of ids){
      assert.match(menu.home(),new RegExp('op26-'+id))
      assert.ok(menu.open(id))
      dom['#op26View'].selectedIndex=1
      dom['#launch26'].onclick()
      assert.equal(launched.sortie.id,id)
      assert.ok(launched.pilotView)
      const {c,f,tape,report}=fly(id,.3,true,launched.seed)
      menu.result(c,f,tape)
      assert.match(html,/Operation cleared/)
      assert.equal(saved.get('express34-'+id+'-'+c.seed),report.score)
      assert.equal(saved.has('express34-'+id+'-'+(c.seed-1)),false)
      dom['#again'].onclick()
      assert.equal(launched,c)
    }
  }finally{globalThis.document=prior}
})
