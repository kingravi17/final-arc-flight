// Offline OIDC tests. No GitHub credentials, network accesses or live writes.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync, sign} from 'node:crypto'

const origin='https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'
const endpoint=origin+'/api/publish39'
const issuer='https://token.actions.githubusercontent.com'
const repository='kingravi17/final-arc-flight'
const ref='refs/heads/main'
const workflow=repository+'/.github/workflows/daily.yml@'+ref
const date='2027-01-01', id='c5'.repeat(32), time=1800000000
const audience=op=>origin+'/publish/'+op+'/'+date+'/'+id
const standard='repo:'+repository+':ref:'+ref
const immutable='repo:kingravi17@14358622/final-arc-flight@1513329051:ref:'+ref

function pair(kid){
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048})
  const jwk={...publicKey.export({format:'jwk'}),kid,use:'sig',alg:'RS256'}
  return {privateKey,jwk}
}
const first=pair('github-test-key'), second=pair('rotated-key')
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url')
function jwt(claims={},header={},key=first){
  const json={
    aud:audience('stage'),iss:issuer,sub:immutable,repository,repository_owner:'kingravi17',
    repository_id:'1513329051',repository_owner_id:'14358622',event_name:'schedule',
    workflow_ref:workflow,runner_environment:'github-hosted',ref,ref_type:'branch',
    head_ref:'',base_ref:'',iat:time,nbf:time-600,exp:time+300,jti:'offline-test',...claims,
  }
  const input=encode({alg:'RS256',typ:'JWT',kid:key.jwk.kid,...header})+'.'+encode(json)
  return input+'.'+sign('sha256',Buffer.from(input),key.privateKey).toString('base64url')
}
function req(token,headers={},method='POST',url=endpoint){
  return new Request(url,{method,headers:{
    'x-arc-operation':'stage','x-arc-id':id,'x-arc-date':date,
    Authorization:'Bearer '+token,...headers,
  }})
}
let seq=0
async function setup(t){
  const {github39}=await import('./functions/github40.js?test='+(++seq))
  const state={now:time,keys:[first.jwk],calls:[],check:github39}
  t.mock.method(Date,'now',()=>state.now*1000)
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    state.calls.push([url,init])
    if(state.response)return state.response()
    return Response.json({keys:state.keys})
  })
  return state
}

test('GitHub Actions can stage or activate only the named flight and digest',async t=>{
  const s=await setup(t)
  const token=jwt()
  assert.deepEqual(await s.check(req(token)),{op:'stage',date,id})
  const other=jwt({aud:audience('activate'),event_name:'workflow_dispatch',sub:standard,job_workflow_ref:workflow})
  assert.deepEqual(await s.check(req(other,{'x-arc-operation':'activate'})),{op:'activate',date,id})
  assert.equal(s.calls.length,1)
  const [[url,init]]=s.calls
  assert.equal(url,issuer+'/.well-known/jwks')
  assert.equal(init.redirect,'manual')
  assert.equal(init.credentials,'omit')
  assert.equal(new Headers(init.headers).has('authorization'),false)
  for(const bad of [
    {'x-arc-operation':'activate'},{'x-arc-operation':'delete'},{'x-arc-id':'a'.repeat(64)},
    {'x-arc-id':'bad'},{'x-arc-date':'2027-01-02'},{'x-arc-date':'2027-02-29'},
  ])assert.equal(await s.check(req(token,bad)),null)
  assert.equal(await s.check(req(token,{},'GET')),null)
  assert.equal(await s.check(req(token,{},'POST','https://elsewhere.invalid/api/publish39')),null)
  assert.equal(await s.check(req(token,{},'POST',origin+'/api/different')),null)
  assert.equal(await s.check(req(other)),null)
})

test('Claim mismatches, PRs, forks, environments and alternate workflows fail before key retrieval',async t=>{
  const s=await setup(t)
  const wrongWorkflow=repository+'/.github/workflows/test.yml@'+ref
  for(const change of [
    {iss:issuer+'/'},{aud:origin},{aud:[audience('stage')]},{sub:'repo:other:ref:'+ref},
    {repository:'someone/final-arc-flight'},{repository_owner:'someone'},{repository_id:'1513329052'},
    {repository_owner_id:'14358621'},{repository_id:undefined},{repository_owner_id:undefined},
    {ref:'refs/heads/dev'},{ref_type:'tag'},{runner_environment:'self-hosted'},{runner_environment:undefined},
    {workflow_ref:undefined},{workflow_ref:wrongWorkflow},{job_workflow_ref:wrongWorkflow},
    {event_name:'pull_request'},{event_name:'pull_request_target'},{event_name:'push'},{event_name:'workflow_call'},
    {head_ref:'feature'},{base_ref:'main'},{sub:'repo:'+repository+':pull_request'},{environment:'staging'},
    {iat:time+31},{nbf:time+1},{iat:time-602},{exp:time},{exp:time+601},{exp:String(time+300)},
    {jti:undefined},{iat:undefined},{nbf:undefined},{exp:undefined},
  ])assert.equal(await s.check(req(jwt(change))),null,JSON.stringify(change))
  assert.equal(s.calls.length,0)
})

test('Malformed compact JWTs, token-provided keys and invalid signatures never authorize',async t=>{
  const s=await setup(t)
  assert.equal(await s.check(new Request(endpoint,{method:'POST'})),null)
  for(const invalid of ['','a.b.c','malformed',jwt()+'.x',jwt()+'=', 'x'.repeat(20000)])
    assert.equal(await s.check(req(invalid)),null)
  for(const header of [{alg:'none'},{alg:'HS256'},{typ:'other'},{kid:''},{kid:'../secret'},
      {jku:'https://elsewhere.invalid/keys'},{jwk:second.jwk},{x5u:'https://elsewhere.invalid/key'},
      {crit:['b64']},{b64:false}])assert.equal(await s.check(req(jwt({},header))),null)
  assert.equal(s.calls.length,0)
  assert.equal(await s.check(req(jwt({},{kid:first.jwk.kid},second))),null)
  const parts=jwt().split('.')
  parts[1]=jwt({event_name:'workflow_dispatch'}).split('.')[1]
  assert.equal(await s.check(req(parts.join('.'))),null)
})

test('Rotated signing keys refresh once, expire and never authorize on failed refresh',async t=>{
  const s=await setup(t)
  assert.ok(await s.check(req(jwt())))
  s.keys=[second.jwk]
  assert.ok(await s.check(req(jwt({},{},second))))
  assert.equal(s.calls.length,2)
  assert.equal(await s.check(req(jwt())),null)
  assert.equal(s.calls.length,2)
  s.now+=301
  s.response=()=>new Response(null,{status:503})
  assert.equal(await s.check(req(jwt({iat:s.now,exp:s.now+300},{},second))),null)
  assert.equal(s.calls.length,3)
})

test('Key substitution, failed JWKS calls and tokens expiring during lookup fail closed',async t=>{
  const s=await setup(t)
  for(const response of [
    ()=>Response.json({keys:[{...first.jwk,use:'enc'}]}),
    ()=>Response.json({keys:[{...first.jwk,alg:'other'}]}),
    ()=>Response.json({keys:[first.jwk,first.jwk]}),
    ()=>Response.json({keys:[]}),()=>new Response('not JSON'),
    ()=>{throw Error('offline')},
    ()=>{s.now+=301;return Response.json({keys:[first.jwk]})},
  ]){
    s.response=response
    assert.equal(await s.check(req(jwt({iat:s.now,exp:s.now+300}))),null)
    s.now+=6
  }
  assert.equal(s.calls.length,7)
})
