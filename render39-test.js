import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {validateStage,digest,gameRoot,validateMission,attribution,creditedYears} from './render39.mjs'
import {checkFrames} from './web-flyover38.mjs'
import {daily} from './public/flight.js'
import {initial38} from './public/rotation38.js'

function fixture(t){
  const folder=mkdtempSync(join(tmpdir(),'arc-qa39-'))
  t.after(()=>rmSync(folder,{force:true,recursive:true}))
  const bytes=file=>readFileSync(join(gameRoot,file))
  const manifest=JSON.parse(bytes('detail38.json'))
  const aerial=JSON.parse(bytes('aerial38.json'))
  const date='2026-12-29',draw=initial38[date],files={}
  const image=aerial.sites.HYD
  const data={ready:true,date,draw,airport:'HYD',year:2026,runway:'09R',files,
    alignment:manifest.sites.HYD.alignment,
    imagery:{...image,legal:aerial.legal,spanMetres:aerial.spanMetres}}
  const save=()=>writeFileSync(join(folder,'stage38.json'),JSON.stringify(data))
  const alter=(name,content)=>{
    files[name]=digest(content)
    writeFileSync(join(folder,name),content)
    save()
  }
  for(const f of ['detail38-HYD.js','aerial38-HYD.webp','detail38.json','CDLA-Permissive-2.0.txt'])alter(f,bytes(f))
  return {folder,data,alter,save,date}
}
test('Map snapshot verifies the mission, clocks, attribution and checksums',t=>{
  const {folder,date,data,save}=fixture(t)
  const stage=validateStage(folder,date)
  assert.equal(JSON.parse(stage.geometry).id,'HYD')
  assert.deepEqual(stage.credits,attribution('HYD',2026,true))
  assert.throws(()=>validateStage(folder,date,17),/draw/)
  data.imagery.credit='unknown'
  save()
  assert.throws(()=>validateStage(folder,date),/credit/)
  data.files['../disallowed']='x'
  save()
  assert.throws(()=>validateStage(folder,date),/Unexpected/)
  delete data.files['../disallowed']
  data.files['detail38-HYD.js']='0000'
  save()
  assert.throws(()=>validateStage(folder,date),/checksum/)
})
test('An executable map is rejected even when the candidate hash matches',t=>{
  const {folder,alter,date}=fixture(t)
  const name='detail38-HYD.js'
  const source=readFileSync(join(folder,name),'utf8')
  alter(name,source+';globalThis.__stageExecuted=true')
  assert.throws(()=>validateStage(folder,date),SyntaxError)
  assert.equal(globalThis.__stageExecuted,undefined)
  alter(name,source.replace('{"id"','{"__proto__":{},"id"'))
  assert.throws(()=>validateStage(folder,date),/Invalid map key/)
})
test('Draw and credits must reproduce the real daily mission',()=>{
  const date='2026-12-29',c=daily(date),draw=initial38[date]
  const meta={date,draw,airport:c.a.id,runway:c.a.rwy,time:c.time,visibility:c.vis,wet:c.wet,
    crosswind:c.cross,headwind:c.head,seed:c.seed,path:'lens',credits:attribution(c.a.id,2026,true)}
  validateMission(meta)
  assert.throws(()=>validateMission({...meta,draw:11}),/draw/)
  assert.throws(()=>validateMission({...meta,path:'basic'}),/basic/)
  assert.throws(()=>validateMission({...meta,credits:[]}),/credits/)
  assert.throws(()=>validateMission({...meta,crosswind:-17}),/conditions/)
})
test('QA excludes title pixels and detects blanks, freezes, lost credits and short clips',()=>{
  const size=320*180,data=Buffer.alloc(size*8)
  for(let f=0;f<8;f++){
    for(let j=0;j<size;j++)data[f*size+j]=(j+f*3)%110
    data.fill(205,f*size+172*320,f*size+173*320)
  }
  assert.equal(checkFrames(data,8,24).frames,8)
  assert.throws(()=>checkFrames(data,9,24),/frame count/)
  assert.throws(()=>checkFrames(Buffer.from(data).fill(0,0,130*320),8,24),/Blank/)
  assert.throws(()=>checkFrames(Buffer.from(data).fill(0,172*320,176*320),8,24),/attribution/)
  const frozen=Buffer.from(data)
  data.copy(frozen,size,0,128*320)
  assert.throws(()=>checkFrames(frozen,8,24),/Frozen/)
})

test('Composite imagery names all acquisition years and no extra years',()=>{
  const image={acquired:'2026-01-31',contributors:[{acquired:'2026-01-31'},{acquired:'2025-12-11'}],
    credit:'Contains modified Copernicus Sentinel data 2025, 2026'}
  assert.equal(creditedYears(image,2026),'2025, 2026')
  assert.throws(()=>creditedYears({...image,credit:'Contains modified Copernicus Sentinel data 2026'},2026))
})
