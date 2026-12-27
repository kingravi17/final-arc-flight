import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync} from 'node:fs'
import {gateway,harden,readBounded} from './functions/guard29.js'
import {nativeApi} from './functions/erase25.js'
import {onRequest} from './functions/api.js'
import {journalAPI} from './functions/log.js'

const root='https://game.invalid'
const native=['https://appassets.androidplatform.net','finalarc://localhost']
const pilot='f'.repeat(32)
const request=(path,method='GET',headers={},body)=>new Request(root+path,{method,headers,body,duplex:'half'})
const serve=async r=>harden(await nativeApi(r,()=>gateway(r,async bounded=>Response.json({
  method:bounded.method,bytes:(await bounded.arrayBuffer()).byteLength,hasDevice:bounded.headers.get('X-Arc-Pilot')===pilot
}))))
function chunks(...sizes){
  return new ReadableStream({start(c){for(const size of sizes)c.enqueue(new Uint8Array(size));c.close()}})
}
test('Browser CSP permits exactly the packaged inline scripts, including the refresh module',()=>{
  const headers=readFileSync('public/_headers','utf8')
  assert.match(headers,/^\/\*\r?\n/)
  for(const rule of ['X-Content-Type-Options: nosniff','Referrer-Policy: no-referrer','X-Frame-Options: DENY',
    "frame-ancestors 'none'","object-src 'none'","base-uri 'none'",'camera=()','microphone=()','geolocation=()'])assert.ok(headers.includes(rule),rule)
  const allowed=headers.match(/script-src ([^;]+)/)[1].split(/\s+/)
  const expected=["'self'"]
  for(const page of readdirSync('public').filter(s=>s.endsWith('.html'))){
    // HTML parsing normalizes CR and CRLF before computing the CSP digest.
    const html=readFileSync('public/'+page,'utf8').replace(/\r\n?/g,'\n')
    for(const [,attributes,source] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
      if(/\bsrc\s*=/i.test(attributes))continue
      const hash="'sha256-"+createHash('sha256').update(source).digest('base64')+"'"
      assert.ok(allowed.includes(hash),page+' changed. Update public/_headers with '+hash)
      expected.push(hash)
    }
  }
  assert.deepEqual(allowed.sort(),expected.sort())
})
test('Byte limits hold for chunked requests, missing or unreliable length and UTF-8',async()=>{
  for(const [path,max] of [['/api',2048],['/api/log',10000]]){
    const good=await serve(request(path,'POST',{},chunks(4,max-4)))
    assert.equal(good.status,200)
    assert.equal((await good.json()).bytes,max)
    for(const headers of [{},{'content-length':'8'},{'content-length':String(max+1)}]){
      const bad=await serve(request(path,'POST',headers,chunks(max-2,3)))
      assert.equal(bad.status,413)
    }
    assert.equal((await serve(request(path,'POST',{},'é'.repeat(max/2+1)))).status,413)
  }
  const huge=request('/api','POST',{'content-length':'8888888888'},'{}')
  assert.equal(await readBounded(huge,2048),null)
  assert.equal(huge.bodyUsed,false)
  assert.equal((await serve(request('/api','POST',{'content-encoding':'gzip'},'{}'))).status,415)
  assert.equal((await serve(request('/api/erase','DELETE',{},'x'))).status,413)
})
test('Private identifiers travel only through headers or a validated request body',async()=>{
  for(const name of ['pilot','%70ilot','receipt','attempt']){
    const response=await serve(request('/api?'+name+'='+pilot))
    assert.equal(response.status,400)
    assert.ok(!(await response.text()).includes(pilot))
  }
  assert.equal((await serve(request('/api/log','GET',{'X-Arc-Pilot':'bad'}))).status,400)
  const res=await serve(request('/api/log?view=history','GET',{'X-Arc-Pilot':pilot}))
  assert.equal((await res.json()).hasDevice,true)
  assert.equal((await onRequest({request:request('/api?pilot='+pilot),env:{DB:{}}})).status,400)
  assert.equal((await journalAPI(request('/api/log?view=history&pilot='+pilot),{})).status,400)
})
test('Browser writes accept the same site, native apps get scoped CORS, other origins are denied',async()=>{
  for(const origin of [root,...native]){
    const response=await serve(request('/api','POST',{origin},'{}'))
    assert.equal(response.status,200)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin===root?null:origin)
    assert.equal(response.headers.get('Cache-Control'),'no-store')
    assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
    assert.equal(response.headers.get('Referrer-Policy'),'no-referrer')
    assert.equal((await serve(request('/api/erase','DELETE',{origin,'X-Arc-Pilot':pilot}))).status,200)
    if(origin!==root)assert.equal((await serve(request('/api/log','OPTIONS',{origin}))).status,204)
  }
  for(const origin of ['https://other.invalid','null','http://appassets.androidplatform.net']){
    const blocked=await serve(request('/api','POST',{origin},'{}'))
    assert.equal(blocked.status,403)
    assert.equal(blocked.headers.get('Access-Control-Allow-Origin'),null)
    assert.equal((await serve(request('/api/erase','DELETE',{origin}))).status,403)
  }
  for(const [path,method] of [['/api','PUT'],['/api/log','DELETE'],['/api/erase','POST'],['/api/erase','GET']]){
    assert.equal((await serve(request(path,method))).status,405)
  }
})
