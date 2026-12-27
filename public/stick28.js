// Local thumb reach, independent of the response curve or flight model.
const key = 'arc.stickLayout28'
const defaults = Object.freeze({ side:'left', size:100, inset:0, lift:0, dead:7 })
const fields = [
  ['size','Stick size',75,135,5],
  ['inset','Move inward',0,100,1],
  ['lift','Raise stick',0,100,1],
  ['dead','Dead zone',0,22,1]
]
const clamp = (v,a,b)=>Math.max(a,Math.min(v,b))
export function cleanStick28(value){
  const p = { ...defaults, side:value?.side === 'right' ? 'right':'left' }
  for(const [k,,a,b,step] of fields){
    if(Number.isFinite(value?.[k]))p[k]=clamp(Math.round(value[k]/step)*step,a,b)
  }
  return p
}
let profile=defaults
try { profile=cleanStick28(JSON.parse(localStorage.getItem(key))) } catch {}
export const stickDead28 = () => profile.dead / 100
const $ = id => document.getElementById(id)
let updateFlight

// Fit the square touch region on its chosen side of the screen. A larger
// thumb pad may slide further from the bezel, never over a flight button.
// Every candidate is either the desired centre or tangent to a blocked area.
export function fitStick28(p,screen,base,blocks){
  const {w,h,cockpit}=screen
  const pad=base.width
  const gap=3
  const outer=base.x
  const lower=base.y+pad
  const size=Math.max(68,Math.round(pad*p.size/100))
  const side=Math.max(outer+pad,w*(cockpit && w>h ? .22 : .398))
  // The glass cockpit occupies the middle of a portrait screen.
  const protectedTop = cockpit && w<=h ? (screen.naval ? .81 : .78):.47
  const top=Math.max(0, Math.min(base.y, h*protectedTop))
  const initial=Math.min(size,side-outer,lower-top)
  for(let d=initial;d>=Math.min(68,initial);d-=2){
    const far=side-d, high=lower-d
    const x=outer+Math.min(far-outer,188)*p.inset/100
    const y=high-Math.min(high-top,185)*p.lift/100
    const xx=[x,outer,far], yy=[y,high,top]
    for(const b of blocks){
      xx.push(b.x-gap-d,b.x+b.width+gap)
      yy.push(b.y-gap-d,b.y+b.height+gap)
    }
    let pick, best=Infinity
    for(const u of xx)for(const v of yy){
      const error=(u-x)**2+(v-y)**2
      if(error>=best||u<outer||u>far||v<top||v>high)continue
      if(blocks.some(b=>u+d+gap>b.x&&u<b.x+b.width+gap&&v+d+gap>b.y&&v<b.y+b.height+gap))continue
      pick={x:u,y:v,width:d}
      best=error
    }
    if(pick)return pick
  }
  return base
}

export function bindStick28(game,signal){
  const stick=$('stick')
  // Mirror only the position of lower controls. Readouts, rudder order and
  // instrument interaction stay upright. Never reflect the rendered scene.
  const group=['power','deckControls24','advanced','crew','airRadio','brake']
  const changed=new Set()
  let raf=0,held=false,deferred=false
  function clear(){
    for(const el of changed)el.style.removeProperty('translate')
    stick.style.removeProperty('scale')
    changed.clear()
  }
  const move=(el,x,y)=>{
    el.style.translate=`${x}px ${y}px`
    changed.add(el)
  }
  function place(){
    raf=0
    if(held){deferred=true;return}
    clear()
    const p=profile, right=p.side==='right'
    game.classList.toggle('rightThumb28',right)
    if(!right && p.size===100 && !p.inset && !p.lift)return
    if(game.hidden||!$('pauseMenu').hidden)return
    const w=game.clientWidth,h=game.clientHeight
    const base=stick.getBoundingClientRect()
    if(!base.width)return
    const blocks=[],mirrors=[]
    const shallow=w>h && h<=510
    for(const id of group){
      const el=$(id)
      if(!el||el.hidden)continue
      const rect=el.getBoundingClientRect()
      if(!rect.width||!rect.height)continue
      // Flight configuration lives in the top strip on short screens.
      // Its fixed-position rudders need their own protected footprint.
      if(shallow && (id==='advanced' || id==='airRadio')){
        const parts=id==='advanced'?el.querySelectorAll('button'):[el]
        for(const item of parts){
          const b=item.getBoundingClientRect()
          if(b.width)blocks.push({x:right?w-b.right:b.x,y:b.y,width:b.width,height:b.height})
        }
      }else{
        if(right)mirrors.push([el,w-rect.right-rect.left])
        blocks.push(rect)
      }
    }
    // Work on the left in normalised coordinates. Reflect the final boxes
    // once, including asymmetrical notch and home indicator clearance.
    const power=$('power').getBoundingClientRect()
    const edge=right?Math.max(8,w-power.right):base.x
    const protectedLeft=Math.max(8,base.x)
    const air=document.querySelectorAll('.gauge,.air-band,#instrumentDock button,#avionics button,#airPerf')
    for(const el of air){
      const b=el.getBoundingClientRect()
      if(!b.width||!b.height||b.bottom<base.top*.4)continue
      blocks.push({x:right?w-b.right:b.x,y:b.y,width:b.width,height:b.height})
    }
    const fit=fitStick28(p,{w,h,cockpit:game.classList.contains('cockpit'),naval:game.classList.contains('naval23')},
      {x:edge,y:base.y,width:base.width},blocks)
    const center=fit.x+fit.width/2
    for(const [el,x] of mirrors)move(el,el.id==='power'?protectedLeft-power.x:x,0)
    move(stick,(right?w-center:center)-base.x-base.width/2,fit.y+fit.width/2-base.y-base.height/2)
    stick.style.scale=String(fit.width/base.width)
  }
  function queue(){
    if(!raf && !signal.aborted)raf=requestAnimationFrame(place)
  }
  function release(){held=false;if(deferred){deferred=false;queue()}}
  stick.addEventListener('pointerdown',()=>{held=true},{signal})
  for(const event of ['pointercancel','pointerup','lostpointercapture'])stick.addEventListener(event,release,{signal})
  window.addEventListener('resize',queue,{signal})
  // Listen only for layout transitions. Several HUD attributes are written
  // each frame even when their value stays the same.
  const changes=new MutationObserver(records=>{
    if(records.some(r=>r.oldValue!==r.target.getAttribute(r.attributeName)))queue()
  })
  changes.observe(game,{attributes:true,attributeFilter:['class'],attributeOldValue:true})
  // Captions and configuration rows can resize between frames without
  // changing their hidden state. Refit on size changes, never mid-drag.
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(queue) : null
  for(const id of [...group,'pauseMenu']){
    const el=$(id)
    if(el)changes.observe(el,{attributes:true,attributeFilter:['hidden'],attributeOldValue:true})
    if(el && (id==='advanced' || id==='airRadio'))sizes?.observe(el)
  }
  signal.addEventListener('abort',()=>{
    changes.disconnect()
    sizes?.disconnect()
    if(raf)cancelAnimationFrame(raf)
    clear()
    game.classList.remove('rightThumb28')
    updateFlight=null
  },{once:true})
  updateFlight=queue
  if(profile.side==='right')game.classList.add('rightThumb28')
  queue()
}

export function installStick28(){
  const panel=$('training20')
  if(!panel||$('joystick28'))return
  const open=document.createElement('button')
  open.type='button'
  open.id='joystick28'
  open.setAttribute('aria-haspopup','dialog')
  open.innerHTML=`<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12"/><path d="M16 1v6m0 18v6M1 16h6m18 0h6"/><circle cx="16" cy="16" r="4"/></svg>
    <span>Joystick layout<small></small></span><b aria-hidden="true">›</b>`
  $('feelNote').after(open)
  const sheet=document.createElement('dialog')
  sheet.id='stickSettings28'
  sheet.setAttribute('aria-labelledby','layoutHeading28')
  sheet.innerHTML=`<header><h2 id="layoutHeading28">Joystick layout</h2>
    <button type="button" id="cancelStick28" aria-label="Cancel changes">×</button></header>
    <section><div class="layout28">
      <div class="placement28" id="placement28" aria-hidden="true">
        <div class="runway28"><i></i></div><span class="level28"></span>
        <span class="lever28"></span><span id="thumb28"></span>
      </div>
      <div id="hands28" role="group" aria-label="Joystick hand">
        <button id="leftStick28" type="button">Left stick</button>
        <button id="rightStick28" type="button">Right stick</button>
      </div>
      <p>Drag to place the stick. The throttle swaps sides. Spacing adapts to keep controls clear.</p>
    </div>
    <div class="sliders28">${fields.map(([k,title,min,max,step])=>`<div><label for="stick-${k}28">${title}<output id="${k}Read28" for="stick-${k}28"></output></label><input type="range" id="stick-${k}28" min="${min}" max="${max}" step="${step}"${k==='dead'?' aria-describedby="deadNote28"':''}></div>`).join('')}
      <p id="deadNote28">A wider dead zone ignores small movements. Change sensitivity in Fine tune.</p>
    </div></section>
    <footer><button id="resetStick28" type="button">Reset layout</button>
      <button id="saveStick28" class="primary" type="button">Apply</button></footer>`
  document.body.append(sheet)
  let draft, held=null
  const preview=$('placement28')
  function summary(){
    const right=profile.side==='right'
    open.querySelector('small').textContent=(right?'Right':'Left')+' stick · '+profile.size+'% · '+profile.dead+'% dead zone'
    for(const dt of panel.querySelectorAll('dt')){
      if(dt.textContent==='Thrust')dt.nextElementSibling.textContent=(right?'Left':'Right')+' slider · W S'
    }
  }
  summary()
  const pad=$('thumb28')
  function draw(){
    const right=draft.side==='right'
    $('leftStick28').setAttribute('aria-pressed',String(!right))
    $('rightStick28').setAttribute('aria-pressed',String(right))
    preview.classList.toggle('right28',right)
    preview.style.setProperty('--dia28',Math.round(56*draft.size/100)+'px')
    preview.style.setProperty('--in28',draft.inset/100)
    preview.style.setProperty('--up28',draft.lift/100)
    for(const [k] of fields){
      const el=$('stick-'+k+'28')
      el.value=draft[k]
      el.setAttribute('aria-valuetext',draft[k]+'%')
      $(k+'Read28').textContent=draft[k]+'%'
    }
  }
  function reach(e){
    if(e.pointerId!==held)return
    const w=preview.clientWidth,h=preview.clientHeight,d=pad.offsetWidth
    const r=preview.getBoundingClientRect()
    const x=e.clientX-r.left-preview.clientLeft,y=e.clientY-r.top-preview.clientTop
    if(x>w*.53)draft.side='right'
    if(x<w*.47)draft.side='left'
    const pct=v=>Math.round(100*clamp(v,0,1))
    draft.inset=pct(((draft.side==='left'?x:w-x)-8-d/2)/(w*.47-8-d))
    draft.lift=pct((h-8-y-d/2)/(h-16-d))
    draw()
  }
  preview.onpointerdown=e=>{
    if(held!==null||e.button!==0)return
    held=e.pointerId
    preview.setPointerCapture(held)
    reach(e)
  }
  preview.onpointermove=reach
  preview.onlostpointercapture=preview.onpointerup=preview.onpointercancel=e=>{
    if(held===e.pointerId)held=null
  }
  for(const [k] of fields)$('stick-'+k+'28').oninput=e=>{
    draft[k]=Number(e.target.value)
    draw()
  }
  $('leftStick28').onclick=()=>{draft.side='left';draw()}
  $('rightStick28').onclick=()=>{draft.side='right';draw()}
  $('resetStick28').onclick=()=>{draft={...defaults};draw()}
  $('cancelStick28').onclick=()=>sheet.close()
  $('saveStick28').onclick=()=>{
    profile=cleanStick28(draft)
    try { localStorage.setItem(key,JSON.stringify(profile)) }catch{}
    summary()
    updateFlight?.()
    sheet.close()
  }
  sheet.onclose=()=>{held=null}
  open.onclick=()=>{
    draft={...profile}
    draw()
    sheet.showModal()
    sheet.querySelector('section').scrollTop=0
  }
}

