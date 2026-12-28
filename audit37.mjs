// Restrict comparisons to the deployed game's public assets. The activation
// clock lives in Final Arc. This job never deploys or writes a player record.
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {inspect37} from './dispatch37.mjs'
import {daily,day} from './public/flight.js'
import {airportLight37} from './public/daylight37.js'
import {setTimeout as wait} from 'node:timers/promises'
const mode=process.argv[2]
if(!['prepare','verify'].includes(mode))throw Error('Use prepare or verify')
const origin='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
const folder=resolve(process.argv[3]||'C:/ArcLive/daily')
const date=day(mode==='prepare'?1:0)
const c=daily(date),a=c.a
const activation=date+'T00:00:00Z'
const now=new Date()
const report={action:mode,checkedAt:now.toISOString(),activation,date,airport:a.id,city:a.city,runway:a.rwy,
 link:origin+'/refresh',status:'pending',assets:[]}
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
 const flight=await inspect37(date)
 const light=airportLight37(c)
 Object.assign(report,flight,{simulatedLight:{source:light.moon?'moon':'sun',
   elevationDegrees:+light.elevation.toFixed(2),azimuthDegrees:+light.azimuth.toFixed(2)}})
 const files=['refresh.html','sw.js','app.js','flight.js','daily37.js','survey37.js','ports.js','geography.js',
   'landscape.js','ground37.js','chart37.js','chart37.css','daylight37.js','weather.js','sky14.js',
   'site-'+a.id+'.js','cover-'+a.id+'-'+c.time+'.webp']
 for(let j=0;j<files.length;j+=4)report.assets.push(...await Promise.all(files.slice(j,j+4).map(verifyAsset)))
 if(date!==day(mode==='prepare'?1:0))throw Error('UTC rollover during checks. Run again.')
 report.status=mode==='prepare'?'ready for UTC rotation':'current UTC assets verified'
}catch(e){report.status='investigate';report.issue=e.message;process.exitCode=1}
const path=resolve(folder,date+'-'+mode+'.json')
await writeFile(path,JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report,null,2),path)
