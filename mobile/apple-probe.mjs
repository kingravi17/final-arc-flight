// Exercise the literal simulator probe from Game.swift in desktop WebKit.
// A local HTTPS stand-in cannot prove WKURLSchemeHandler or native link routing.
import assert from 'node:assert/strict'
import {webkit} from 'playwright-core'
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
const [folder, swift]=process.argv.slice(2)
const source=readFileSync(swift,'utf8').split('let script = #"""')[1].split('"""#')[0]
const base='https://appassets.androidplatform.net'
const routes={
    drop:'Lifeline',scan:'Valley survey',glide:'Silent final',wave:'Runway closed',turn:'Monsoon turn',
    carrier:'Catch the wire',crosswind:'Crosswind watch',storm:'Black squall',
    emergency:'Emergency flights',gear:'Gear jam',engine:'Engine out',brakes:'Anti-skid loss',
    flaps:'Half flaps',reserve:'Hydraulic loss',reject:'Touch and go',tower:'Late clearance',energy:'Daily checkride',qualify:'Carrier flights',
}
const mime={html:'text/html',js:'application/javascript',woff2:'font/woff2',jpg:'image/jpeg',webp:'image/webp',
    css:'text/css',json:'application/json',png:'image/png',txt:'text/plain',wav:'audio/wav',mp3:'audio/mpeg'}
const browser=await webkit.launch({headless:true})
try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route('**/*',r=>{
        const url=new URL(r.request().url()), name=url.pathname.slice(1)||'index.html'
        const f=resolve(folder,name)
        if (url.origin!==base|| !/^[A-Za-z0-9_.-]+$/.test(name)||!existsSync(f)){
            errors.push('Unexpected request '+url.pathname)
            return r.abort()
        }
        return r.fulfill({body:readFileSync(f),contentType:mime[name.split('.').pop()]||'application/octet-stream'})
    })
    await page.addInitScript({content:"window.webkit={messageHandlers:{finalarc:{postMessage:m=>{const r=JSON.parse(m);if(r.type==='smoke')window.snapshot=JSON.parse(r.value)}}}};\n"+source})
    let marker=''
    const wait=async (target,end=false)=>{
        await page.waitForFunction(([title,quit])=>{
            let v=window.snapshot
            return v&&(v.errors.length>0||(v.ready&&(quit?v.history.length===5&&v.home:v.heading===title)))
        },[target,end],{timeout:45000})
        const data=await page.evaluate(()=>window.snapshot)
        assert.deepEqual(data.errors,[])
        assert.ok(data.marker)
        marker ||= data.marker
        assert.equal(marker,data.marker)
        return data
    }
    for(const [code,title] of Object.entries(routes)){
        await page.goto(base+'/?check='+code+'#'+code,{waitUntil:'domcontentloaded'})
        await wait(title)
    }
    for(const [code,title] of Object.entries(routes)){
        assert.equal(await page.evaluate(id=>window.arcMission(id),code),true)
        await wait(title)
    }
    console.log(Object.keys(routes).length, 'fresh and', Object.keys(routes).length, 'warm browser links passed with a persistent storage marker.')
    await page.evaluate(()=>{window.arcSmokeFlight=true;window.arcMission('storm')})
    const end=await wait('',true)
    assert.deepEqual(end.history,['#startMission','#pause','#resume','#pause','#quit'])
    assert.deepEqual(errors,[])
    console.log(end.version, 'Storm start, pause, resume, pause, quit and home passed. No external requests.')
} finally {await browser.close()}

