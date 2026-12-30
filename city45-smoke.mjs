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
  const native=code.includes('native')&&!mobile
  const adaptive=code.includes('adaptive')&&!mobile
  const uhd=native||adaptive||code.includes('uhd')&&!mobile
  const page=await browser.newPage({viewport:uhd?{width:3840,height:2160}:code.includes('fullhd')?{width:1920,height:1080}:wide?{width:844,height:390}:mobile?{width:390,height:844}:{width:1280,height:720},
    deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
  await page.route('**/*',route=>route.request().method()==='GET'&&route.request().url().startsWith(origin+'/')?route.continue():route.abort())
  await page.addInitScript(()=>{
    localStorage.setItem('arc-audio','off')
    window.upload49=[];window.life50=[];window.alloy51=[];window.facade52=[];window.nature53=[]
    const gl=WebGL2RenderingContext.prototype
    for(const method of ['texSubImage2D','texImage2D']){
      const upload=gl[method]
      gl[method]=function(...args){
        const img=args.at(-1)
        if(/\/land50(-1|-4)?\.webp$/.test(img?.src))window.upload49.push(img.naturalWidth)
        if(/\/life50(-1|-4)?\.webp$/.test(img?.src))window.life50.push(img.naturalWidth)
        if(/\/alloy51(-1|-4)?\.webp$/.test(img?.src))window.alloy51.push(img.naturalWidth)
        if(/\/nature53(-1|-4)?\.webp$/.test(img?.src))window.nature53.push(img.naturalWidth)
        if(/\/facade52(-1|-4)?\.webp$/.test(img?.src))window.facade52.push(img.naturalWidth)
        return upload.apply(this,args)
      }
    }
  })
  const surface49=new Set()
  const errors=[],tiles=new Set(),textures=new Set(),bakes=new Set(),close=new Set(),distance=new Set()
  page.setDefaultTimeout(130000)
  page.on('pageerror',e=>{console.log('error',e.message);errors.push(e.message)})
  page.on('console',m=>{if(/Flight loading/.test(m.text()))console.log(m.text().slice(0,400));if(/shader error|GL_INVALID|INVALID_|context_lost/i.test(m.text())){console.log(m.text().slice(0,900));errors.push(m.text().slice(0,70))}})
  page.on('response',r=>{
    const name=new URL(r.url()).pathname
    if(/v45-\d+-\d+\.bin/.test(name)&&r.ok())tiles.add(name)
    if(name==='/distance48.webp'&&r.ok())distance.add(name)
    if(/land50(-1|-4)?\.webp/.test(name)&&r.ok())surface49.add(name)
    if(/close47(-1)?\.webp/.test(name)&&r.ok())close.add(name)
    if(/photo46(-1)?\.webp/.test(name)&&r.ok())bakes.add(name)
    if(/(ground45|facade52)(-1|-4)?\.webp/.test(name)&&r.ok())textures.add(name)
  })
  page.on('worker',worker=>console.log(code,'worker',worker.url().split('/').pop()))
  await page.goto(origin+'/#'+(landing?'practice-':'city-')+id)
  assert.equal(await page.locator('#airport option:checked').innerText().then(s=>s.slice(0,3)),id)
  if(uhd){
    await page.locator('.preflight summary').click()
    await page.selectOption('#flightGraphics',adaptive?'balanced':native?'uhd':'high')
    await page.locator('.preflight summary').click()
  }
  if(code.includes('straight'))await page.selectOption('#entry50','straight')
  if(code.includes('visual'))await page.selectOption('#entry50','visual')
  if(code.includes('take'))await page.selectOption('#operation',{index:1})
  if(code.includes('coat')){
    await page.locator('.preflight summary').click()
    await page.selectOption('#finish49','coated')
    assert.equal(await page.evaluate(()=>localStorage.getItem('arc.finish49')),'coated')
    await page.locator('.preflight summary').click()
  }
  if(code.includes('night'))await page.selectOption('#light','Night')
  if(code.includes('dusk'))await page.selectOption('#light','Dusk')
  if(code.includes('wet'))await page.selectOption('#wet','Wet')
  const start=page.locator('form .primary')
  console.log(code,await start.innerText())
  if(mobile)await start.tap()
  else await start.click()
  try{
    await page.waitForFunction(()=>document.querySelector('#viewport')?.worldWidth&&document.getElementById('loading').hidden)
    if(!landing)await page.waitForFunction(()=>/CITY FLIGHT|OSM|PULL UP/.test(document.querySelector('#airPhase')?.textContent+' '+document.querySelector('#airPrompt')?.textContent),null,{timeout:11000})
    await page.waitForTimeout(2600)
    if(code.includes('cockpit')){
      await page.locator('#camera').tap()
      await page.waitForTimeout(2300)
      assert.match(await page.locator('#camera').innerText(),/Cockpit/i)
    }
    if(code.includes('bank')){
      const check=async(name)=>{
        console.log(name,await page.locator('#airPhase').textContent(),await page.locator('#airPrompt').textContent())
        await page.screenshot({path:join(out,code+'-'+name+'.jpg'),quality:96})
      }
      assert.match(await page.locator('#airPhase').textContent(),/VALLEY ENTRY/)
      await check('entry')
      await page.waitForFunction(()=>document.querySelector('#airPrompt').textContent.includes('RED ROOF'),null,{timeout:60000})
      await page.waitForTimeout(3900)
      await check('roof')
      await page.waitForFunction(()=>document.querySelector('#airPhase').textContent.includes('LEFT TURN'),null,{timeout:30000})
      await check('left')
      await page.keyboard.down('ArrowLeft')
      await page.waitForTimeout(2100)
      await page.keyboard.up('ArrowLeft')
      await check('bank')
      await page.locator('#gear').click()
      await page.waitForTimeout(2600)
    }
    if(code.includes('turn')){
      for(const [name,ms] of [['entry',0],['roof',22200],['cue',8300]]){
        await page.waitForTimeout(ms)
        console.log(name,await page.locator('#airPrompt').textContent())
        await page.screenshot({path:join(out,code+'-'+name+'.jpg'),quality:94})
      }
    }
    if(code.includes('sample')){
      const first=tiles.size
      // Count actual finished main scene draws too. A browser may deliver
      // animation callbacks even if the game skipped its render that frame.
      const {intervals,draws,delayed}=await page.evaluate(async()=>{
        const {Scene}=await import('/three.js')
        const previous=Scene.prototype.onAfterRender
        const canvas=document.querySelector('#viewport')
        let draws=0,started=false
        const delayed=[]
        const observer=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')?new PerformanceObserver(list=>{
          for(const frame of list.getEntries()){
            if(delayed.length>=6)break
            const heavy=Array.from(frame.scripts||[]).sort((a,b)=>b.duration-a.duration)[0]
            delayed.push([Math.round(frame.startTime), Math.round(frame.duration),heavy?.sourceURL?.split('/').pop(),heavy?.sourceFunctionName,Math.round(heavy?.duration||0)])
          }
        }):null
        observer?.observe({type:'long-animation-frame'})
        Scene.prototype.onAfterRender=function(renderer,...args){
          if(started&&renderer.domElement===canvas&&!renderer.getRenderTarget()){draws++;started=false}
          return previous.call(this,renderer,...args)
        }
        try{
          return await new Promise(resolve=>{
            const f=[]
            function sample(t){
              started=true
              f.push(t)
              if(t-f[0]>=20000)resolve({draws,delayed,intervals:f.slice(1).map((x,i)=>x-f[i])})
              else requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
          })
        }finally{observer?.disconnect();Scene.prototype.onAfterRender=previous}
      })
      if(delayed.length)console.log('long frames [ms, span, script, fn, cost]',JSON.stringify(delayed))
      const fps=1000*intervals.length/intervals.reduce((v,n)=>v+n,0)
      intervals.sort((a,b)=>a-b)
      console.log('20 s',JSON.stringify({draws,renderFps:+(fps*draws/intervals.length).toFixed(1),fps:+fps.toFixed(1),p95:+intervals[Math.floor(intervals.length*.95)].toFixed(2),
        p99:+intervals[Math.floor(intervals.length*.99)].toFixed(2),over50ms:intervals.filter(n=>n>50).length,
        slowest:+intervals.at(-1).toFixed(2),tiles:[first,tiles.size]}))
      assert.ok(draws>=intervals.length*.95,'game did not render consistently')
      if(!landing)assert.ok(tiles.size>first,'expected city streaming during frame sample')
    }
    if(code.includes('long')){
      const first=tiles.size
      await page.screenshot({path:join(out,code+'-start.jpg'),quality:92})
      await page.waitForTimeout(12000)
      console.log('mid-flight',await page.locator('#airPrompt').textContent(),'districts fetched',first,'→',tiles.size)
      await page.screenshot({path:join(out,code+'-middle.jpg'),quality:92})
      await page.waitForTimeout(10200)
      assert.ok(tiles.size>first,'expected streaming while moving')
    }
  }finally{
    console.log(code,'map downloads',tiles.size,'surfaces',[...textures].join(' '),
     await page.locator('#airPrompt').textContent({timeout:5000}).catch(()=>'no prompt'))
    await page.screenshot({path:join(out,code+'.jpg'),quality:92})
  }
  const dimensions=await page.locator('#viewport').evaluate(c=>[c.worldWidth,c.worldHeight,c.getContext('webgl2').getError()])
  console.log(code,'world and GL',dimensions)
  assert.equal(dimensions[2],0)
  if(uhd)assert.deepEqual(await page.locator('#viewport').evaluate(c=>[c.width,c.height]),[3840,2160])
  if(uhd&&!adaptive)assert.deepEqual(dimensions.slice(0,2),[3840,2160])
  if(adaptive)assert.ok(dimensions[0]<3840&&dimensions[0]>0)
  await page.locator('#pause').click()
  const report=await page.locator('#frameReport').innerText()
  console.log(code,'pause',report)
  if(!landing){assert.ok(tiles.size>0);assert.match(report,/[1-9][\d,]* buildings/i)}
  assert.equal(textures.size,code.includes('night')?1:2)
  assert.equal(bakes.size,1)
  const atlases=await page.evaluate(()=>window.upload49)
  console.log(code,'Uploaded surface widths',atlases)
  if(adaptive)assert.match(report,/scene \d+×\d+/i)
  const faces=await page.evaluate(()=>window.facade52)
  console.log(code,'Facade uploads',faces)
  const facadeTier=mobile?1024:(native||adaptive)?4096:2048
  assert.ok(textures.has('/facade52'+(mobile?'-1':facadeTier===4096?'-4':'')+'.webp'))
  if(faces.length)assert.ok(faces.includes(facadeTier))
  if(!landing||id==='IXL')assert.ok(faces.length,'facade texture did not reach GPU')
  const nature=await page.evaluate(()=>window.nature53)
  console.log(code,'Nature uploads',nature)
  assert.ok(nature.includes(facadeTier),'matching nature texture did not reach GPU')
  const alloys=await page.evaluate(()=>window.alloy51)
  console.log(code,'Alloy uploads',alloys)
  if(!code.includes('legacy'))assert.ok(alloys.includes(mobile?1024:(native||adaptive)?4096:2048))
  assert.ok(atlases.includes(mobile?1024:(native||adaptive)?4096:2048))
  assert.ok((await page.evaluate(()=>window.life50)).includes(mobile?1024:(native||adaptive)?4096:2048))
  assert.equal(close.size,1)
  assert.deepEqual([...surface49],[mobile?'/land50-1.webp':(native||adaptive)?'/land50-4.webp':'/land50.webp'])
  assert.equal(distance.size,1,'Kaggle and Blender distant atlas request')
  assert.equal(await page.locator('#viewport').getAttribute('data-path'),'lens')
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{await browser.close()}
