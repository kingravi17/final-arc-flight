import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pending,schedule,publishCloud} from './cloud40.mjs'
import {initial38} from './public/rotation38.js'
import {encode39,live} from './publisher39.mjs'
import {parts39} from './functions/shelf39.js'

const utc='2026-12-28',date='2026-12-29',draw=initial38[date]
const plan={utc,rows:Object.entries(initial38),packs:[],cloudDates:[]}
const read=name=>readFileSync('public/'+name)
const header={date,draw,airport:'HYD',year:2026,count:4000}
const item=encode39(header,[Buffer.from(read('detail38-HYD.js').toString().replace('export default ','')),
 read('aerial38-HYD.webp'),read('fly38-HYD.mp4'),read('still38-HYD.webp'),
 Buffer.from(JSON.stringify({...header,imagery:{},credits:['Sentinel-2']}))])

test('Daily plan covers three locked dates, prioritizes gaps and skips existing cloud releases',()=>{
 const batch=pending(plan,utc)
 assert.deepEqual(batch.map(f=>f.airport),['HYD','SFO','ZRH'])
 const partial={...plan,packs:[item.info]}
 assert.deepEqual(pending(partial,utc).map(f=>f.airport),['SFO','ZRH','HYD'])
 assert.deepEqual(pending({...partial,cloudDates:[date]},utc).map(f=>f.airport),['SFO','ZRH'])
 const packs=batch.map(f=>({...item.info,...f}))
 assert.deepEqual(pending({...plan,packs,cloudDates:packs.map(p=>p.date)},utc),[])
 assert.throws(()=>schedule({...plan,rows:plan.rows.slice(1)},utc))
 assert.throws(()=>schedule({...plan,cloudDates:[date]},utc))
 assert.throws(()=>schedule(plan,date))
})

test('Cloud publish verifies every byte and video range before activation and is safe to repeat',async t=>{
 const ops=[],seen=[],flight=schedule(plan,utc).flights[0]
 const {info,bundle,files,id}=item
 let active=false
 t.mock.method(Date,'now',()=>Date.parse(utc+'T04:00Z'))
 const identity=async(op,d,hash)=>{
   assert.equal(d,date);assert.equal(hash,id)
   return 'test-'+op
 }
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   assert.equal(o.redirect,'error')
   assert.equal(new URL(url).origin,live)
   if(url===live+'/api/outlook')return Response.json({...plan,packs:active?[info]:[],cloudDates:active?[date]:[]})
   if(url===live+'/api/publish39'){
     const op=o.headers['X-Arc-Operation']
     assert.equal(o.headers.Authorization,'Bearer test-'+op)
     ops.push(op)
     if(op==='stage'){assert.deepEqual(o.body,bundle);return Response.json({id,ready:true})}
     assert.deepEqual(seen,[...parts39,'range'])
     active=true
     return Response.json({id,active:true})
   }
   assert(!o.headers?.Authorization)
   const file=url.split('/').at(-1)
   const bytes=files[parts39.indexOf(file)]
   if(o.headers?.Range){
     seen.push('range')
     return new Response(bytes.subarray(0,64),{status:206,headers:{'Content-Range':'bytes 0-63/'+bytes.length}})
   }
   seen.push(file)
   return new Response(bytes)
 })
 await publishCloud(flight,bundle,identity)
 await publishCloud(flight,bundle,identity)
 assert.deepEqual(ops,['stage','activate'])
 await assert.rejects(publishCloud({...flight,draw:1},bundle,identity))
 await assert.rejects(publishCloud(flight,bundle.subarray(12),identity))
 assert.equal(ops.length,2)
})

test('Daily job does not share identity or secrets with the renderer',()=>{
 const s=readFileSync('.github/workflows/daily.yml','utf8')
 const [build,publish]=s.split('\n  publish:')
 assert(build.includes("cron: '17 0,8,16 * * *'"))
 assert(build.includes("cron: '27 0,4,8,12,16,20 * * *'"))
 assert(build.includes("cancel-in-progress: false"))
 assert(build.includes("needs.plan.outputs.date != ''"))
 assert(!build.includes('id-token: write')&&!publish.includes('KAGGLE_API_TOKEN'))
 assert.equal(s.match(/id-token: write/g).length,1)
 assert(build.includes("inputs.require_gpu || github.event_name == 'schedule'"))
 assert(build.includes("!inputs.require_gpu && steps.cuda.outcome != 'success'"))
 assert(!s.includes('pull_request')&&!s.includes('self-hosted'))
 for(const m of s.matchAll(/uses: (\S+)/g))assert.match(m[1],/^actions\/[a-z-]+@[a-f0-9]{40}$/)
})
