// Local/CI operator entry point. Diagnostic JSON stays outside public/.
// Linux uses the bundled Chromium revision for the installed playwright-core.
// npx playwright-core install --with-deps chromium && python3 -m pip install imageio-ffmpeg
// node render39.mjs --date=2026-12-29 --stage=C:/ArcLive/daily/stage/2026-12-29 --out=C:/ArcLive/daily/flyovers
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {lstatSync,readFileSync,realpathSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve,join,relative,isAbsolute,sep} from 'node:path'
import {execFileSync} from 'node:child_process'
import {availableParallelism,tmpdir} from 'node:os'
import {daily} from './public/flight.js'
import {first38,initial38} from './public/rotation38.js'

export const gameRoot=fileURLToPath(new URL('./public/',import.meta.url))
export const digest=b=>createHash('sha256').update(b).digest('hex')
const iso=x=>typeof x==='string'&&/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().startsWith(x)
export function creditedYears(image,year){
  const dates=(image.contributors||[]).map(p=>p.acquired)
  assert(iso(image.acquired)&&year===+image.acquired.slice(0,4)&&dates.length<=32&&dates.every(iso),'Invalid or undated image source')
  const years=[...new Set([image.acquired,...dates].map(x=>x.slice(0,4)))].sort()
  assert(years.length<=8&&image.credit==='Contains modified Copernicus Sentinel data '+years.join(', '),'Incorrect imagery credit')
  return years.join(', ')
}
const validDraw=x=>Number.isInteger(x)&&x>0&&x<=2147483647
const json=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),(key,value)=>{
  assert(!['__proto__','prototype','constructor'].includes(key),'Invalid map key')
  assert(typeof value!=='number'||Number.isFinite(value),'Non-finite map number')
  return value
})
export function readLocal(file,limit){
  const s=lstatSync(file)
  assert(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=limit,'Invalid local file or size')
  return readFileSync(file)
}
export function privateOutput(out){
  const dir=resolve(out), publicDir=realpathSync(gameRoot)
  mkdirSync(dir,{recursive:true})
  const rel=relative(publicDir,realpathSync(dir))
  assert(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel),'Render output must stay outside public/')
  return dir
}
export function parseArgs(argv){
  const args=Object.create(null)
  for(const arg of argv){
    const hit=/^--([a-z]+)=(.+)$/.exec(arg)
    assert(hit&&!Object.hasOwn(args,hit[1]),'Expected one --key=value per option')
    args[hit[1]]=hit[2]
  }
  return args
}
// Keep Playwright's bundled headless Chromium on Linux. The "msedge" channel
// requires a system install, and is only a default on the Windows workstation.
// Software WebGL is restricted to the local, GET-only render and smoke sites.
export function browserPlan39(opts={},platform=process.platform){
  const linux=platform==='linux', windows=platform==='win32'
  const driver=opts.driver||'auto'
  assert(['auto','hardware','d3d11','software'].includes(driver),'Unknown browser graphics driver')
  const software=driver==='software'||(linux&&driver==='auto')
  const channel=opts.browser||(windows?'msedge':undefined)
  const args=['--enable-webgl','--ignore-gpu-blocklist','--disable-background-networking','--disable-background-timer-throttling']
  if(linux)args.push('--disable-dev-shm-usage')
  if(software)args.push('--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader')
  else{
    args.push('--enable-gpu')
    if(windows)args.push('--use-angle=d3d11')
  }
  // SwiftShader uses the game's adaptive-quality path. At 720p this draws an
  // 864×486 scene with the existing ground projections, skipping the separate
  // dynamic shadow pass. The final composite and all text stay native 720p.
  return {launch:{args,headless:true,...(channel&&channel!=='chromium'?{channel}:{})},
    software,preset:software?'auto':'high',sceneScale:software?.675:1,captureMs:software?1_200_000:480_000,
    smokeMs:software?230_000:150_000}
}
export const defaultOutput39=process.platform==='win32'?'C:/ArcLive/daily/flyovers':
  join(process.env.RUNNER_TEMP||tmpdir(),'final-arc-flyovers')
export const encodeThreads39=process.platform==='linux'?Math.min(3,Math.max(1,availableParallelism()-1)):3
export function ffmpegPath(){
  return execFileSync(process.platform==='win32'?'python':'python3',['-c','import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())'],{
    encoding:'utf8',timeout:30000,windowsHide:true}).trim()
}
export function attribution(id,year,microsoft=false,inset=false){
  const list=['© OpenStreetMap contributors','ESA WorldCover','Terrain Tiles']
  if(year)list.push('Contains modified Copernicus Sentinel data '+year)
  if(inset){
    assert(['SFO','ZRH'].includes(id),'No licensed inset credit for this airport')
    list.push(id==='SFO'?'USDA NAIP':'©swisstopo')
  }
  if(microsoft)list.push('Microsoft Global ML Building Footprints')
  return list
}
// A staged .js file is a data container only. Never import, evaluate or serve
// its source. Copy only checked JSON and imagery into an immutable run snapshot.
export function validateStage(folder,date,expectedDraw){
  assert(iso(date)&&date>=first38,'Expected a dated mission')
  const dir=resolve(folder)
  assert(lstatSync(dir).isDirectory()&&!lstatSync(dir).isSymbolicLink(),'Invalid stage directory')
  const bytes=readLocal(join(dir,'stage38.json'),131072)
  const stage=json(bytes),{airport,runway,draw,year,imagery,alignment,files}=stage
  assert(stage.ready===true&&stage.date===date&&validDraw(draw)&&
    (expectedDraw==null||draw===Number(expectedDraw))&&(!initial38[date]||initial38[date]===draw),'Wrong date, missing or changed draw')
  const mission=daily(date,draw)
  assert(airport===mission.a.id&&runway===mission.a.rwy&&/^[A-Z]{3}$/.test(airport),'Wrong mission airport or runway')
  const raster='aerial38-'+airport+'.webp',vector='detail38-'+airport+'.js',terms='CDLA-Permissive-2.0.txt'
  const inset='detail38-'+airport+'.webp'
  const available=new Set([vector,raster,'detail38.json',terms])
  if(['SFO','ZRH'].includes(airport))available.add(inset)
  assert(files&&Object.keys(files).every(x=>available.has(x)),'Unexpected staged file')
  const load=(name,max)=>{
    const b=readLocal(join(dir,name),max)
    assert.equal(digest(b),files[name],'Staged asset checksum mismatch')
    return b
  }
  if(stage.inset||Object.hasOwn(files,inset)){
    // Same named bundled insets that the game currently uses for SFO and ZRH.
    const ref=json(readLocal(join(gameRoot,'aerial38.json'),262144)).details[airport]
    assert(ref&&stage.inset?.asset===inset&&stage.inset.legal===ref.legal&&
      stage.inset.credit===ref.credit&&stage.inset.sha256===files[inset]&&
      load(inset,8_388_608).equals(readFileSync(join(gameRoot,inset))),'Changed or unlicensed inset')
  }
  const map=load(vector,4_194_304), prefix='export default '
  assert.equal(map.subarray(0,prefix.length).toString(),prefix,'Expected a plain JSON map')
  const data=json(map.subarray(prefix.length))
  const manifest=json(load('detail38.json',262144)),site=manifest.sites[airport]
  const {buildings,runways,apron,taxi,source}=data
  assert(data.id===airport&&site?.file===vector&&source?.alignment?.runway===runway,'Geometry mismatch')
  assert.deepEqual(source.alignment,alignment)
  assert.deepEqual(site.alignment,alignment)
  assert(alignment.startDifferenceM>=0&&(alignment.startDifferenceM<=35||alignment.osmOverlap>=.48)&&
    Math.hypot(...runways[0].slice(1,3))<=12&&
    Math.hypot((alignment.pavedEnd[0]-imagery.lat)*111320,(alignment.pavedEnd[1]-imagery.lon)*111320*Math.cos(imagery.lat*Math.PI/180))<=12&&
    Math.abs(runways[0][3])<=30&&runways[0][4]>=.72*alignment.lengthM&&runways[0][4]<=1.08*alignment.lengthM&&
    Math.abs((alignment.axisTrueDeg-imagery.ang*180/Math.PI+540)%360-180)<.01,'Misaligned runway')
  const line=(p,min=4)=>Array.isArray(p)&&p.length>=min&&p.length<=4096&&p.length%2===0&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<30000)
  assert(Array.isArray(buildings)&&buildings.length>=1&&buildings.length<=4000&&buildings.length===site.count,'Invalid building count')
  for(const b of buildings)assert(Array.isArray(b)&&b.length===6&&Number.isFinite(b[0])&&b[0]>=20&&b[0]<1e7&&
    Number.isFinite(b[1])&&b[1]>=0&&b[1]<=190&&line(b[2],6)&&b[2].length<=700&&b[2].every(x=>Number.isInteger(x)&&Math.abs(x)<20000)&&[0,1,2].includes(b[3])&&
    [0,1].includes(b[4])&&[0,1].includes(b[5]),'Invalid building record')
  for(const [paths,min,n] of [[apron,6,site.aprons],[taxi,4,site.taxiways]])
    assert(Array.isArray(paths)&&paths.length===n&&paths.length>0&&paths.length<=10000&&paths.every(p=>line(p,min)),'Invalid apron or taxiway')
  assert(Array.isArray(runways)&&runways.length<=40&&runways[0]?.[0]===runway&&runways[0][4]>0&&
    runways.every(r=>Array.isArray(r)&&r.length===6&&typeof r[0]==='string'&&r[0].length<=10&&line(r.slice(1,5))&&Number.isFinite(r[5])&&r[5]>0&&r[5]<=200),'Invalid runway data')
  const ms=buildings.filter(b=>b[5]).length
  assert.equal(ms,source.microsoft)
  assert(manifest.sources.some(s=>s.author==='© OpenStreetMap contributors'&&s.license?.includes('odbl/1-0'))&&
    manifest.sources.some(s=>s.author==='OurAirports'&&s.license==='Public domain'),'Missing geometry credits')
  if(ms||Object.hasOwn(files,terms)){
    assert(manifest.sources.some(s=>s.author==='Microsoft'&&s.terms===terms),'Missing building credits')
    assert(load(terms,65536).equals(readFileSync(join(gameRoot,terms))),'Invalid building licence')
  }
  const image=load(raster,8_388_608)
  assert(image.toString('ascii',0,4)==='RIFF'&&image.readUInt32LE(4)+8===image.length&&image.toString('ascii',8,16)==='WEBPVP8 '&&
    (image.readUInt16LE(26)&16383)===1536&&(image.readUInt16LE(28)&16383)===1536,'Invalid WebP raster dimensions')
  const ref=json(readLocal(join(gameRoot,'site-'+airport+'.js'),8_388_608).subarray(prefix.length))
  assert(iso(imagery.acquired)&&Number.isInteger(year)&&year===+imagery.acquired.slice(0,4)&&
    imagery.asset===raster&&imagery.sha256===files[raster]&&imagery.pixels===1536&&imagery.spanMetres===15360&&
    /^(https:\/\/sentinels\.copernicus\.eu\/)/.test(imagery.legal)&&
    ['lat','lon','ang'].every(k=>imagery[k]===ref[k]),'Invalid georeferencing or imagery credit')
  const photoYear=creditedYears(imagery,year)
  const credits=attribution(airport,photoYear,ms>0,['SFO','ZRH'].includes(airport))
  return {date,airport,runway,draw,year,photoYear,count:buildings.length,credits,id:digest(bytes),image,raster,vector,geometry:Buffer.from(JSON.stringify(data))}
}

export function validateMission(info,stage){
  const {date,draw,airport,runway}=info
  assert(iso(date)&&(!stage||stage.date===date),'Wrong rendered date')
  assert(date<first38||validDraw(draw)&&(!initial38[date]||initial38[date]===draw),'Invalid or altered mission draw')
  const c=daily(date,draw)
  assert.deepEqual([airport,runway,info.seed,info.time,info.visibility,info.wet,info.crosswind,info.headwind],
    [c.a.id,c.a.rwy,c.seed,c.time,c.vis,!!c.wet,c.cross,c.head],'Incorrect rendered conditions')
  if(stage){
    assert.equal(draw,stage.draw)
    assert.equal(info.stageId,stage.id)
    assert.equal(info.detail,stage.count)
    assert.deepEqual(info.credits,stage.credits,'Incorrect rendered credits')
  }else{
    const known=['HYD','SFO','ZRH'].includes(airport)
    assert.deepEqual(info.credits,attribution(airport,info.photoYear||(known?2026:null),known?airport==='HYD':!!info.microsoft,['SFO','ZRH'].includes(airport)),'Incorrect rendered credits')
  }
  assert.equal(info.path,'lens','The game fell back to a basic renderer')
}

if(import.meta.main){
  const opts=parseArgs(process.argv.slice(2))
  assert(Object.keys(opts).every(k=>['date','stage','out','playwright','draw','driver','browser'].includes(k))&&
    opts.stage&&opts.out&&opts.date,'Expected --date --stage --out and optional --draw, --driver, --browser or --playwright')
  const stage=validateStage(opts.stage,opts.date,opts.draw)
  const out=privateOutput(opts.out),label=stage.date+'-'+stage.airport
  const argv=['--stage='+resolve(opts.stage),'--out='+out,'--dates='+stage.date,'--draw='+stage.draw,'--width=1280','--fps=24']
  for(const key of ['playwright','driver','browser'])if(opts[key])argv.push('--'+key+'='+opts[key])
  function run(tool,args,timeout){
    execFileSync(process.execPath,[fileURLToPath(new URL(tool,import.meta.url)),...args],{
      timeout,windowsHide:true,stdio:['ignore','inherit','inherit']
    })
  }
  run('./flyover38.mjs',argv,browserPlan39(opts).captureMs+270_000)
  const source=json(readLocal(join(out,label+'.json'),65536))
  validateMission(source,stage)
  assert(source.width===1280&&source.height===720&&source.frames===240&&source.fps===24&&source.length===10,'Invalid master format')
  run('./web-flyover38.mjs',[out,label],300000)
  const report=json(readLocal(join(out,label+'.qa.json'),65536))
  assert(report.stageId===stage.id&&report.status==='verified'&&report.draw===stage.draw&&
    report.video.sha256===digest(readLocal(join(out,'web',label+'.mp4'),25000000))&&
    report.poster.sha256===digest(readLocal(join(out,'web',label+'.webp'),2000000)),'QA report mismatch')
  console.log('VERIFIED',label,'1280x720 24fps 10s')
}
