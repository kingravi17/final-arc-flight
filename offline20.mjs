import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
p.setDefaultTimeout(60000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.goto(process.argv[2]+'/refresh')
await p.waitForSelector('.cover')
await p.waitForFunction(async()=> (await caches.keys()).includes('final-arc-v33.8.0')&&(await (await caches.open('final-arc-v33.8.0')).keys()).some(req=>req.url.includes('/site-')))
await p.tap('#loggingInfo');assert.equal(await p.isChecked('#stats34'),false);await p.tap('#home');assert.match(await p.innerText('#loggingInfo'),/Private on device/);await p.context().setOffline(true)
await p.reload()
await p.waitForSelector('#play')
console.log('Offline', await p.innerText('.brand'))
await p.tap('#play')
await p.waitForSelector('#game:visible')
console.log('daily running', await p.innerText('#hud'))
await p.tap('#audio')
await p.reload()
await p.tap('#play')
await p.waitForSelector('#game:visible')
assert.equal(await p.getAttribute('#audio','aria-pressed'),'false')
await p.tap('#audio')
assert.equal(await p.getAttribute('#audio','aria-pressed'),'true')
console.log('mute persisted and toggled back on offline')
await p.tap('#pause');await p.tap('#quit');await p.tap('#openLog');await p.waitForSelector('.record34');console.log('Local',await p.innerText('.record34'));assert.deepEqual(errors,[])
}finally{await b.close()}
