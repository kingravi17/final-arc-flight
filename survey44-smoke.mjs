// Local renderer smoke test, no account, storage or production endpoints.
import {createServer} from 'node:http'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const [out,lib,binary,...ids]=process.argv.slice(2)
const {chromium}=await import(pathToFileURL(resolve(lib,'index.mjs')))
await mkdir(out,{recursive:true})
const csp=(await readFile('public/_headers','utf8')).match(/Content-Security-Policy: ([^\r\n]+)/)[1]
const server=createServer(async(req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.slice(1)
 if(!/^[\w.-]+$/.test(name)){res.writeHead(404);res.end();return}
 try{
  const body=await readFile('public/'+name)
  res.setHeader('Content-type',({js:'text/javascript',mjs:'text/javascript',html:'text/html',css:'text/css',json:'application/json',webp:'image/webp',woff2:'font/woff2'})[name.split('.').pop()]||'application/octet-stream')
  res.setHeader('Content-Security-Policy',csp)
  res.end(body)
 }catch{res.writeHead(404);res.end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({executablePath:binary,headless:true,args:['--disable-background-timer-throttling','--enable-webgl','--ignore-gpu-blocklist']})
try{
 for(const code of ids.length?ids:['HYD']){
 const id=code.slice(0,3),phone=code.endsWith('-phone')
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:810},hasTouch:phone,deviceScaleFactor:phone?2:1})
 page.setDefaultTimeout(105000)
 const errors=[]
 page.on('console',msg=>{if(['error','warning'].includes(msg.type())){console.log(msg.type(),msg.text().slice(0,620));if(/fallback|shader error|program not valid|unavailable|INVALID_|WebGL: CONTEXT_LOST/i.test(msg.text()))errors.push(msg.text().slice(0,270))}})
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)})
 if(code.includes('-city')){
   const tiles=[]
   page.on('request',r=>{if(!r.url().startsWith(origin))tiles.push(r.url())})
   await page.goto(origin+'/city44.html?airport='+id)
   assert.equal(tiles.length,0)
   await page.click('#start')
   try{
     await page.waitForFunction(()=>document.getElementById('map').dataset.ready||document.getElementById('note').textContent.includes('unavailable'),null,{timeout:60000})
   }finally{
     console.log(id,await page.locator('#note').innerText(),tiles.length,'tile/index requests')
     await page.screenshot({path:join(out,code+'.jpg'),quality:92})
   }
   assert.ok(tiles.length>1&&tiles.every(url=>url.startsWith('https://tiles.openfreemap.org/planet')||url.startsWith('blob:')||url.startsWith('data:')))
   assert.equal(await page.locator('#map').getAttribute('data-ready'),'yes')
   await page.click('#field')
   await page.waitForTimeout(2000)
   await page.click('#town')
   await page.close()
   continue
 }
 await page.goto(origin+'/survey44.html?airport='+id+(code.endsWith('-inspect')?'&outline=927':''))
 await page.waitForFunction(()=>!!document.querySelector('#world').dataset.ready||document.body.classList.contains('basic')||document.querySelector('#status').textContent.includes('Unable'))
 console.log(id,await page.locator('#status').innerText(),await page.locator('#note').innerText(),await page.locator('#output').innerText())
 assert.equal(await page.locator('#world').getAttribute('data-ready'),id)
 async function save(view){
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  await page.screenshot({path:join(out,code+'-'+view+'.jpg'),quality:91})
  const url=await page.locator('#world').evaluate(canvas=>canvas.toDataURL('image/jpeg',.94))
  await writeFile(join(out,code+'-'+view+'-map.jpg'),Buffer.from(url.split(',')[1],'base64'))
 }
 await page.waitForFunction(()=>document.fonts.status==='loaded')
 await save('airport')
 if(code.endsWith('-inspect')){
   assert.match(await page.locator('#note').innerText(),/filtered from gameplay/)
   assert.equal(await page.locator('#object').getAttribute('href'),'https://www.openstreetmap.org/way/1062257484')
 }else if(id==='HYD'&&!code.endsWith('-only')){
   await page.selectOption('#point','terminal')
   if(!phone)await page.selectOption('#quality','uhd')
   await save('terminal')
   console.log('terminal',await page.locator('#output').innerText(),await page.locator('#note').innerText())
   if(!phone)assert.equal(await page.locator('#output').innerText(),'3840 × 2160')
   assert.match(await page.locator('#note').innerText(),/Game model/)
   assert.equal(await page.locator('#object').getAttribute('href'),'https://www.openstreetmap.org/relation/13609059')
   await page.selectOption('#point','final')
   await save('final')
 }
 if(id==='LHR'||id==='KTM'){
   await page.locator('summary').click()
   assert.ok(await page.locator('#building option').count()<=101)
   if(id==='LHR'){
     await page.fill('#search','r334919')
     const indices=await page.locator('#building option').evaluateAll(os=>os.slice(1).map(o=>o.value))
     assert.ok(indices.length>=2)
     assert.equal(new Set(indices).size,indices.length)
     for(const i of indices){
       await page.selectOption('#building',i)
       assert.equal(await page.locator('#building').inputValue(),i)
       assert.equal(new URL(page.url()).searchParams.get('outline'),i)
     }
     console.log('independent Heathrow ring selections',indices)
   }
   if(id==='KTM')await page.locator('#next').click()
 }
 assert.deepEqual(errors,[])
 await page.close()
 }
}finally{await browser.close();server.close()}
