// Isolated browser practice smoke test. Never submit flights to a server.
import {mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [out,lib,origin,...ids]=process.argv.slice(2)
if(!['http://127.0.0.1:8080','http://127.0.0.1:8788','https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev'].includes(origin))throw Error('Unknown test host')
const {chromium}=await import(pathToFileURL(resolve(lib,'index.mjs')))
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--mute-audio']})
try{
 for(const code of ids){
  const id=code.slice(0,3),wide=code.includes('wide'),mobile=wide||code.includes('phone'),landing=code.includes('land')
  const page=await browser.newPage({viewport:wide?{width:844,height:390}:mobile?{width:390,height:844}:{width:1280,height:720},
    deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
  await page.route('**/*',route=>route.request().method()==='GET'&&route.request().url().startsWith(origin+'/')?route.continue():route.abort())
  await page.addInitScript(()=>localStorage.setItem('arc-audio','off'))
  const errors=[],tiles=new Set(),textures=new Set()
  page.setDefaultTimeout(130000)
  page.on('pageerror',e=>{console.log('error',e.message);errors.push(e.message)})
  page.on('console',m=>{if(/shader error|GL_INVALID|INVALID_|context_lost/i.test(m.text())){console.log(m.text().slice(-550));errors.push(m.text().slice(0,70))}})
  page.on('response',r=>{
    const name=new URL(r.url()).pathname
    if(/v45-\d+-\d+\.bin/.test(name)&&r.ok())tiles.add(name)
    if(/(ground|facades)45(-1)?\.webp/.test(name)&&r.ok())textures.add(name)
  })
  page.on('worker',worker=>console.log(code,'worker',worker.url().split('/').pop()))
  await page.goto(origin+'/#'+(landing?'practice-':'city-')+id)
  assert.equal(await page.locator('#airport option:checked').innerText().then(s=>s.slice(0,3)),id)
  const start=page.locator('form .primary')
  console.log(code,await start.innerText())
  if(mobile)await start.tap()
  else await start.click()
  try{
    await page.waitForFunction(()=>document.querySelector('#viewport')?.worldWidth&&document.getElementById('loading').hidden)
    if(!landing)await page.waitForFunction(()=>/3D MAP.*[4-9]|3D MAP.*10|[4-9],\d\d\d BLDG|OSM/.test(document.querySelector('#airPrompt')?.textContent),null,{timeout:65000})
    await page.waitForTimeout(2400)
  }finally{
    console.log(code,'map downloads',tiles.size,'surfaces',[...textures].join(' '),
     await page.locator('#airPrompt').textContent({timeout:5000}).catch(()=>'no prompt'))
    await page.screenshot({path:join(out,code+'.jpg'),quality:92})
  }
  const dimensions=await page.locator('#viewport').evaluate(c=>[c.worldWidth,c.worldHeight,c.getContext('webgl2').getError()])
  console.log(code,'world and GL',dimensions)
  assert.equal(dimensions[2],0)
  await page.locator('#pause').click()
  const report=await page.locator('#frameReport').innerText()
  console.log(code,'pause',report)
  if(!landing){assert.ok(tiles.size>0);assert.match(report,/[1-9][\d,]* buildings/i)}
  assert.equal(textures.size,2)
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
