import {registerPacks39,movie39,asset39} from './packs39.js'
import {day,daily,goals} from './flight.js'
import {first38,initial38,salt38,register38} from './rotation38.js'
const key='final-arc-weather38'
const local=()=>document.documentElement.hasAttribute('data-local')
export const confirmed38=date=>date<first38||!!salt38(date)
export const custom38=date=>!local()&&!confirmed38(date)
export function cache38(){
 try{
   const data=JSON.parse(localStorage.getItem(key))
   if(Array.isArray(data))register38(data)
   else if(data?.rows&&register38(data.rows))registerPacks39(data.packs||[])
 }catch{}
}
let pending
export function refresh38(){
 if(local())return Promise.resolve(false)
 if(pending)return pending
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),3200)
 pending=fetch('/api/outlook',{credentials:'omit',signal:ctl.signal,cache:'no-store'})
   .then(r=>r.ok?r.json():null).then(pack=>{
     if(!pack||pack.utc!==day()||!register38(pack.rows))return false
     if(!registerPacks39(pack.packs||[]))return false
     try{localStorage.setItem(key,JSON.stringify({rows:pack.rows,packs:pack.packs||[]}))}catch{}
     document.getElementById?.('dispatch38')?.dispatchEvent(new Event('outlook38'))
     return true
   }).catch(()=>false).finally(()=>{clearTimeout(timer);pending=null})
 return pending
}
export function view38(){
 const flights=[1,2,3].map(i=>daily(day(i)))
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'})
 return `<section id="dispatch38"><div class="kicker38">FINAL ARC &nbsp;/&nbsp; FLIGHT DESK</div>
  <h2>Next three flights</h2>
  <p>One challenge opens each day at 00:00 UTC. Everyone flies the same simulated conditions.</p>
  ${flights.map((c,i)=>{
   const {a,date}=c, pack=movie39(c), recorded=pack||initial38[date]===salt38(date)
   const poster=pack?asset39(pack,'poster.webp'):'still38-'+a.id+'.webp'
   const clip=pack?asset39(pack,'movie.mp4'):'fly38-'+a.id+'.mp4'
   const ok=confirmed38(date)
   return `<section class="card38" data-revision="${date}/${salt38(date)||0}/${pack?.id||''}">
    <div class="strip38"><time datetime="${date}">${fmt.format(new Date(date))}</time>
      <span>${a.id} &nbsp; / &nbsp; RWY ${a.rwy}</span></div>
    <h3>${a.city}</h3>
    ${!ok?'<p>Reference flight · Connect to Final Arc for the confirmed draw.</p>':''}
    <div class="sky38">${c.time} · ${c.vis} · ${c.wet?'Wet':'Dry'} runway</div>
    <div class="wind38">${Math.abs(c.cross)} kt crosswind ${c.cross>0?'→':c.cross<0?'←':''} &nbsp;·&nbsp; ${c.head} kt headwind</div>
    <div class="goal38">${goals[c.objective]}</div>
    ${recorded?`<video controls muted playsinline preload="none" poster="${poster}" aria-label="${a.city} simulated airport flyover" src="${clip}"></video>`:''}
    ${pack?`<div class="source39">3D survey · ${pack.count.toLocaleString('en')} outlines · <a href="${asset39(pack,'sources.json')}">Sources ↗</a></div>`:''}
    <div class="row38"><button data-chart38="${i+1}">3D map ↗</button><button data-view38="${i+1}">Flyover ↗</button></div>
   </section>`
  }).join('')}
  <p>Game simulations using public map data. Building heights, scenery and weather are approximate. <a href="credits.html">Map credits</a></p>
  <button class="primary" id="back38">Back to today</button></section>`
}

// Never reset the playhead of a playing, paused mid-clip or seeking player.
// Unrelated cards can still receive the new forecast and scenery.
export function busyClip38(player){
 return !!player&&!player.error&&(player.seeking||(!player.ended&&(!player.paused||player.currentTime>0)))
}

export function watchOutlook38(root){
 let waiting=false,timer
 function update(){
   if(!root.isConnected)return
   const template=document.createElement('template')
   template.innerHTML=view38()
   const next=template.content.querySelectorAll('.card38')
   waiting=false
   root.querySelectorAll('.card38').forEach((card,i)=>{
     if(card.dataset.revision===next[i].dataset.revision)return
     const player=card.querySelector('video')
     if(busyClip38(player)||card.matches(':active')||
        (card.contains(document.activeElement)&&!(player?.ended&&player===document.activeElement))){
       waiting=true
       return
     }
     card.replaceWith(next[i])
   })
 }
 function resume(){if(waiting)queueMicrotask(update)}
 function midnight(){
   timer=setTimeout(()=>{
     if(!root.isConnected)return
     refresh38().then(ok=>{if(!ok)update()})
     midnight()
   },Date.parse(day(1))-Date.now()+50)
 }
 midnight()
 root.addEventListener('outlook38',update)
 for(const e of ['ended','seeked','focusout','pointerup','pointercancel','error'])root.addEventListener(e,resume,true)
 return ()=>clearTimeout(timer)
}
