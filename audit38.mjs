// Restrict comparisons to the deployed game's public assets. The activation
// clock lives in Final Arc. This job never deploys or writes a player record.
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {inspect37} from './dispatch37.mjs'
import {register38,salt38,initial38,first38} from './public/rotation38.js'
import {detailed38} from './public/survey38.js'
import {loadSite} from './public/geography.js'
import {daily,day} from './public/flight.js'
import {airportLight37} from './public/daylight37.js'
import {setTimeout as wait} from 'node:timers/promises'
const mode=process.argv[2]
if(!['prepare','verify'].includes(mode))throw Error('Use prepare or verify')
const origin=process.argv[4]==='local'?'http://127.0.0.1:18149':'https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
const folder=resolve(process.argv[3]||'C:/ArcLive/daily')
const utc=day()
const pack=await fetch(origin+'/api/outlook',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)}).then(r=>r.json())
if(pack.utc!==utc||!register38(pack.rows)||pack.rows.some(([date])=>date>day(3)))throw Error('Invalid dispatch')
for(let i=0;i<=3;i++)if(day(i)>=first38&&!pack.rows.some(([date])=>date===day(i)))throw Error('Missing locked flight for '+day(i))
const report={utc,action:mode,checkedAt:new Date().toISOString(),flights:[],link:origin+'/refresh?mission=outlook',status:'pending',assets:[]}
await mkdir(folder,{recursive:true})
async function verifyAsset(name){
 const bytes=await readFile(new URL('./public/'+name,import.meta.url))
 const route=name==='refresh.html'?'refresh':name
 for(let i=0;i<3;i++){
  try{
    const r=await fetch(origin+'/'+route,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(22000)})
    if(!r.ok)throw Error('HTTP '+r.status)
    if(!bytes.equals(Buffer.from(await r.arrayBuffer())))throw Error('remote content differs')
    return name
  }catch(e){if(i===2)throw Error(name+': '+e.message);await wait((i+1)*2500)}
 }
}
try{
 const files=['refresh.html','sw.js','app.js','flight.js','daily37.js','survey37.js','ports.js','geography.js',
   'landscape.js','ground37.js','chart37.js','chart37.css','daylight37.js','weather.js','sky14.js',
   'flyover38.js','outlook38.css','outlook38.js','survey38.js','packs39.js','rotation38.js','scene38.js',
   'aerial38.json','detail38.json','apron.js','skyline.js','render.js','stands18.js']
 for(const offset of (mode==='prepare'?[1,2,3]:[0])){
   const date=day(offset),c=daily(date),a=c.a
   const flight=await inspect37(date)
   const light=airportLight37(c)
   flight.draw=salt38(date)
   flight.simulatedLight={source:light.moon?'moon':'sun',
   elevationDegrees:+light.elevation.toFixed(2),azimuthDegrees:+light.azimuth.toFixed(2)}
   files.push('site-'+a.id+'.js','cover-'+a.id+'-'+c.time+'.webp')
   const m=await loadSite(a)
   if(detailed38.includes(a.id)){
     if(m.detail38?.buildings?.length<100||!m.detail38)throw Error(a.id+' missing buildings')
     flight.surveyFootprints=m.detail38.buildings.length
     flight.additionalBuildings=m.detail38.buildings.filter(r=>!r[4]).length
     files.push('detail38-'+a.id+'.js','aerial38-'+a.id+'.webp')
     if(a.id!=='HYD')files.push('detail38-'+a.id+'.webp')
   }
   if(initial38[date]===salt38(date)){
     files.push('fly38-'+a.id+'.mp4','still38-'+a.id+'.webp')
     flight.video=origin+'/fly38-'+a.id+'.mp4'
   }
   report.flights.push(flight)
 }
 for(let j=0;j<files.length;j+=4)report.assets.push(...await Promise.all(files.slice(j,j+4).map(verifyAsset)))
 if(utc!==day())throw Error('UTC rollover during checks. Run again.')
 report.status=mode==='prepare'?'ready for UTC rotation':'current UTC assets verified'
}catch(e){report.status='investigate';report.issue=e.message;process.exitCode=1}
const path=resolve(folder,mode==='prepare'?'next-three.json':utc+'-live.json')
await writeFile(path,JSON.stringify(report,null,2)+'\n')
console.log(report.status,report.issue||'',report.assets.length+' public files checked',path)
for(const f of report.flights)console.log(f.date,f.airport,f.weather,f.objective,'simulated score',f.qa.score,'server rules passed',f.qa.serverValidated)
