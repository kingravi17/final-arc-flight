import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,statSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {carrierStart,carrierStep,carrierGrade} from './public/carrier.js'
import {dispatch,missions} from './public/missions.js'
import {precision} from './public/medals.js'
import {jetMix,stormFlash} from './public/jetAudio24.js'

const game=i=>dispatch(missions[i],3,false)
const data=n=>JSON.parse(readFileSync('graphics/'+n+'.json','utf8').replace(/^\uFEFF/,''))
test('Both GPU bakes, all five high resolution maps and matching mobile derivatives verify',()=>{
 const files={...data('render24').files,...data('clouds24').files}
 const phone=data('mips24')
 assert.equal(Object.keys(files).length,5)
 for(const [name,info] of Object.entries(files)){
   const small=name.replace('.webp','-1.webp')
   assert.equal(phone[small].source,info.sha256)
   assert.deepEqual([phone[small].width*2,phone[small].height*2],info.dimensions)
   for(const [key,entry] of [[name,info],[small,phone[small]]]){
     const buf=readFileSync('public/'+key)
     assert.equal(buf.length,entry.bytes)
     assert.equal(createHash('sha256').update(buf).digest('hex'),entry.sha256)
   }
 }
})
test('One version across bootstrap, cache and refresh with a complete offline shell for all missions',()=>{
 const js=readFileSync('public/sw.js','utf8')
 const {shell,version}=runInNewContext(js+'\n;({shell,version})',{self:{addEventListener(){}}})
 for(const file of ['app.js','refresh.html'])assert.ok(readFileSync('public/'+file,'utf8').includes(version.split('-v')[1]))
 for(const path of shell)assert.ok(statSync('public'+(path==='/'?'/index.html':path)).size,path)
 assert.ok(shell.includes('/jetAudio24.js'))
 for(const m of missions)assert.ok(shell.includes('/m'+m.index+'.webp'))
})
test('Bank, speed and wire medal limits reject marginal misses on both sides',()=>{
 const check=(i,offset,speed,bank,wire=3)=>precision(game(i),{wire,contact:{offset,speed,bank}})
 for(const side of [-1,1]){
   assert.ok(check(14,1.5*side,145+side*5,2).ok)
   assert.ok(!check(14,1.5*side,145+side*5.001,2).ok)
   assert.match(check(14,1.501*side,145,1).detail,/Outside/)
   assert.ok(check(13,2*side,146,5).ok)
   assert.ok(!check(13,2*side,146,5.001).ok)
   assert.ok(!check(12,0,145,0,3+side).ok)
 }
})
test('Engine pitch, throttle, camera attenuation, airbrake hiss, rain and lightning cues',()=>{
 const f={power:0,airspeed:145,z:-3200}
 const low=jetMix(f,0,false), mid=jetMix({...f,power:57},0,false), high=jetMix({...f,power:100},0,false)
 for(const key of ['rumble','crackle','fan','whistle'])assert.ok(low[key]<mid[key]&&high[key]>mid[key])
 assert.equal(low.rain,0)
 assert.ok(jetMix({...f,spoiler:1},1,true).wind>low.wind)
 assert.ok(jetMix(f,1,true).rain>0 && jetMix(f,1,false).lowpass<low.lowpass)
 assert.ok(jetMix(f,2,false).volume<.05)
 assert.equal(stormFlash(6.7),0)
 assert.ok(stormFlash(6.92)>.5)
 assert.equal(stormFlash(8.12),0)
})
test('180 deterministic adversarial approaches with jitter, stalls, throttle stops and simultaneous axes',()=>{
 let seed=2401
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 for(let i=0;i<180;i++){
   const c=game(12+i%3), f=carrierStart(c)
   f.hook=i%5!==0
   let until=0,u
   for(let frame=0;!f.done && frame<9000;frame++){
     if(f.t>=until){
       until=f.t+.22+rand()*4
       const axis=()=>Math.round(2*rand())-1
       u={x:axis(),y:axis(),rudder:axis(),throttle:[0,57,88,100][Math.floor(rand()*4)],brake:rand()<.3}
     }
     carrierStep(f,c,u,.016+rand()*.12)
     if(![f.v,f.x,f.h,f.z,f.airspeed,f.heading,f.roll,f.vs,f.power,f.attitude].every(Number.isFinite))assert.fail('Non-finite state '+i)
   }
   assert.ok(f.done && f.t < 670,'still airborne beyond fuel and glide budget '+i)
   const snapshot=JSON.stringify(f)
   carrierStep(f,c,{x:1,y:1,throttle:100},.12)
   assert.equal(JSON.stringify(f),snapshot)
   const {score}=carrierGrade(f)
   assert.ok(Number.isInteger(score)&&score>=0&&score<=1000)
   if(f.crash||f.failed||!f.wire)assert.equal(score,0)
 }
})
test('Embedded update fallback respects a blocked worker, offline clients, stale caches and mission allowlist',async()=>{
 const src=readFileSync('public/refresh.html','utf8').split('<script type="module">')[1].split('</script>')[0]
 async function visit(sw,online=true,mission='storm'){
   const link={},message={}
   let target
   const navigator={onLine:online}
   Object.defineProperty(navigator,'serviceWorker',{get(){if(sw==='denied')throw Error('Storage denied');return sw}})
   const location={search:'?mission='+mission,replace:value=>{target=value}}
   await runInNewContext(src,{navigator,location,URLSearchParams,document:{querySelector:key=>key==='main a'?link:message}})
   return {link:link.href,target,message:message.textContent}
 }
 const blocked={register:async()=>{throw Error('Blocked')}}
 for(const policy of [null,blocked,'denied',{register:async()=>undefined}])assert.equal((await visit(policy)).target,'/#storm')
 assert.equal((await visit(blocked,true,'crosswind')).target,'/#crosswind')
 assert.equal((await visit(blocked,true,'https://invalid.test')).target,'/')
 for(const v of [await visit(blocked,false),await visit({...blocked,controller:{}})]){
   assert.equal(v.target,undefined)
   assert.equal(v.link,'/#storm')
   assert.match(v.message,/connection/)
 }
})
test('Daily retry and replay appear together before optional score submission',()=>{
 const code=readFileSync('public/app.js','utf8').split('function result(c, m, tape, f) {')[1].split("$('#review').onclick")[0]
 for(const button of ['again','review']){
   assert.equal(code.split('id="'+button+'"').length,2)
   assert.ok(code.indexOf('id="'+button+'"')<code.indexOf('id="post"'))
 }
})
