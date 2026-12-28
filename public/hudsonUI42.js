import {hudsonFlight,hudsonReport} from './hudson42.js'
export const riverTile42=`<button id="hudson42" type="button">
  <span><small>NEW YORK &nbsp; / &nbsp; WATER LANDING</small>
  <strong>Hudson Magic</strong><span>Both engines out · 80 s</span></span>
  <b aria-hidden="true">↗</b></button>`

export function riverBrief42(page,launch,get){
  const best=get('hudsonBest42')
  page(`<section class="riverBrief42">
    <div class="pan42"><img src="./hudson42.webp" width="1360" height="765" alt="Final Arc jet over the Hudson at sunset">
    <span>NEW YORK &nbsp; / &nbsp; EMERGENCY</span><h1>Hudson Magic</h1></div>
    <div class="conditions42"><span>Arc 320</span><span>Dusk</span><span>6 kt crosswind</span><span>80 s</span></div>
    <p>Both engines are out. You have one glide to bring the jet down between the ferries. The rescue boats are waiting.</p>
    <ol><li><strong>Keep the gear up.</strong> Leave flaps at 50% and centre the stick.</li>
    <li><strong>Stay over midriver.</strong> Stay within 300 m of centre. Level the wings at 135–155 kt.</li>
    <li><strong>At 35 ft, pull back</strong> for about one second, then release. Let the river slow you down.</li></ol>
    <label>Camera<select id="seat"><option value="chase">Chase view</option><option value="pilot">Cockpit</option></select></label>
    <button class="primary" id="launchRiver42">Fly Hudson Magic &nbsp; →</button>
    <small>${best?'Personal best '+Number(best)+' / 1000 · ':''}Fictional scenario · Approximate skyline · Game controls only</small>
  </section>`)
  document.querySelector('#launchRiver42').onclick=()=>launch(hudsonFlight(document.querySelector('#seat').value==='pilot'))
}
export function riverResult42(page,launch,get,save,replay,c,f,tape){
  const {ok,score,rows}=hudsonReport(f)
  const cause=f.riverCause||f.crash||f.failed
  const m=f.contact
  if(ok&&score>(get('hudsonBest42')||0))save('hudsonBest42',score)
  const help=ok?'The jet is afloat. Rescue boats are on the way.':
    /gear/i.test(cause)?'Leave the landing gear retracted for the entire glide.':
    /stall/.test(String(cause).toLowerCase())?'Ease off the stick while you still have speed. Save the pull for the final 35 ft.':
    /bank|wing|vessel|shore|pier|corridor|current/i.test(cause)?'Use small bank corrections to stay in midriver. Centre the stick before contact.':
    'Let the jet glide. At 35 ft pull back for a second, then release with the nose slightly high.'
  page(`<section class="riverBrief42 outcome">
    <div class="pan42 short"><img src="./hudson42.webp" width="1360" height="765" alt=""><span>HUDSON MAGIC &nbsp; / &nbsp; ${ok?'AFLOAT':'DEBRIEF'}</span><h1>${score} <small>/ 1000</small></h1></div>
    <h2>${ok?'Safe water landing':cause||'Glide incomplete'}</h2><p>${help}</p>
    <div class="conditions42"><span>${f.t.toFixed(1)} s</span>${m?'<span>'+Math.round(m.speed)+' kt</span><span>'+Math.round(m.sink)+' fpm</span><span>'+m.bank.toFixed(1)+'° bank</span>':''}</div>
    <dl>${rows.map(([key,n,max])=>'<div><dt>'+key+'</dt><dd>'+n+' / '+max+'</dd></div>').join('')}</dl>
    <button class="primary" id="riverRetry42">Fly again</button>
    <div class="pair"><button id="review">Replay</button><button id="brief42">Briefing</button></div>
  </section>`)
  document.querySelector('#riverRetry42').onclick=()=>launch(c)
  document.querySelector('#brief42').onclick=()=>riverBrief42(page,launch,get)
  document.querySelector('#review').onclick=()=>replay(c,tape)
}
