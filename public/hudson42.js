// Fictional arcade exercise. Quantities here describe the game, not aircraft procedures.
import ports from './ports.js'
import {hudsonBoats42} from './hudsonBoats42.js'
const rad=Math.PI/180,kt=.514444,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const startZ=-4100, width=650, aim=400
const tip='Both engines are out. Keep the gear up and the wings level. Centre the stick to glide. At 35 ft, pull briefly to soften the impact. Aim down the middle of the river.'
export function hudsonFlight(pilotView=false){
  const a={...ports.find(p=>p.id==='JFK'),hdg:217,rwy:'RIVER',len:4200,elev:0,type:'city'}
  return {hudson:true,practice:true,pilotView,aircraft:0,seed:5279142,date:'2026-12-15',
    a,cross:6,head:7,gust:1.12,vis:'Clear',time:'Dusk',wet:false,side:1,target:aim,
    offset:49,objective:0,sortie:{
      id:'hudson',advance:hudsonStep,name:'Hudson Magic',powerOut:true,gearUp:true,objective:tip,
      initial:{z:startZ,x:49,v:155,groundSpeed:148,h:246,vs:-4.2,power:0,gear:0,flaps:.5,
        heading:-3.1,yaw:-3.1,pitch:0,attitude:2,vz:76.1,vx:-1.0,river42:true},
      highlight(tape){
        const index=tape.findIndex(s=>s.contact)
        return index<0?null:{index,label:'Water entry',startIndex:Math.max(0,index-148)}
      },
      pause:()=>'<div class="pauseMeta">Hudson Magic · Arc 320</div><h3>One chance to glide</h3><p>'+tip+'</p>',
      cue(f,key=true,alert=''){
        const away=Math.round(Math.abs(f.x))
        const bank=Math.round(Math.abs(f.roll))
        const phase=f.ground?'AFLOAT':f.h<12?'FLARE':f.h<55?'FINAL GLIDE':'BOTH ENGINES OUT'
        const action=f.ground?(outside42(f.contact)?'OUTSIDE RESCUE ZONE':'RESCUE EN ROUTE'):f.gear>.01?'RETRACT GEAR':alert ||
          (away>215&&f.h>15?(f.x>0?'← LEFT · RIVER':'RIVER · RIGHT →'):
          bank>=7?'LEVEL WINGS':f.v<122?'EASE FORWARD':
          f.h<=11&&f.pitch<2.3?(key?'PULL DOWN ↓':'PULL BRIEFLY'):
          f.h<15&&f.pitch>=2.3?'EASE OFF':f.h<48?'FLARE AT 35 FT':
          f.t<7?'GLIDE · GEAR UP':f.v>164?'EASE BACK':'HOLD 135–155 KT')
        return [phase,action]
      },
      hud(c,f,set,alert,key){
        const away=Math.round(Math.abs(f.x)),side=f.x>0?'R':'L'
        const bank=Math.round(Math.abs(f.roll))
        const [phase,action]=c.sortie.cue(f,key,alert)
        set('airPrompt',action)
        set('airCourse','HUDSON · '+String((Math.round(f.heading+c.a.hdg)+360)%360).padStart(3,'0')+'° · '+away+' m '+side)
        set('airPhase',phase)
        set('airWind',f.ground?'RIVER · '+Math.round(f.groundSpeed)+' KT':Math.max(0,(aim-f.z)/1000).toFixed(1)+' km · '+bank+'° BANK')
      },
    }}
}
function strike(f,reason){
  f.riverCause=reason
  f.crash='Water impact'
  f.done=true
}
const outside42=m=>!!m&&(Math.abs(m.offset)>300||m.td< -1550||m.td>2350)
export function riverHazard42(x,h,z,roll,hit,f){
  if(hit ? hit(x,h,z,roll,f?.heading,f?.attitude,f?.gear) : Math.abs(x)+18>=width && h<3)return 'Shoreline strike'
  if(h<27)for(const b of hudsonBoats42)
    if(Math.abs(x-b.x)<18+b.w*.5&&Math.abs(z+b.z)<18+b.d*.5&&h<b.h+18*Math.abs(Math.sin(roll*rad)))
      return 'Vessel strike'
  return ''
}
export function waterEntry42(f){
  if(f.gear>.035)return 'Gear extended on the water'
  if(f.stall||f.v<113)return 'Stalled above the river'
  if(Math.abs(f.roll)>8.5)return 'Wingtip caught the water'
  if(Math.abs(f.heading)>15)return 'Turned across the current'
  if(f.v>167)return 'Water entry too fast'
  if(f.attitude<2.7)return 'Nose too low'
  if(f.attitude>12)return 'Tail struck first'
  if(-f.vs*196.85>640)return 'Too much sink at contact'
  return ''
}
export function hudsonStep(f,c,u,dt,wind){
  const toward=(x,y,s)=>x+(y-x)*(1-Math.exp(-dt*s))
  f.t+=dt
  f.power=0
  f.wind=wind.cross; f.headwind=wind.head; f.updraft=wind.up
  const hazard=riverHazard42(f.x,f.h,f.z,f.roll,c.bankHit42,f)
  if(hazard){
    if(hazard.includes('Shoreline')){ f.crash=hazard;f.done=true }
    else strike(f,hazard)
    return
  }
  if(f.ground){
    const age=f.t-f.touch
    // Planing drag falls with the square of speed. Wave drag dominates
    // the last few knots, leaving the fuselage bobbing on its waterline.
    const old=f.v
    f.v=Math.max(0,f.v-dt*(.0021*f.v*f.v+.14*f.v+2.6))
    f.groundSpeed=f.v
    f.accel=(f.v-old)/dt
    f.vx=f.v*kt*Math.sin(rad*f.heading)+.038*f.wind
    f.vz=f.v*kt*Math.cos(rad*f.heading)
    f.x+=f.vx*dt;f.z+=f.vz*dt
    f.attitude=toward(f.attitude,1.6+.62*Math.sin(age*3),1.32)
    f.roll=toward(f.roll,.86*Math.sin(age*2.35),2.4)
    f.hullDrop=1.85+1.18*(1-Math.exp(-age*1.8))+.095*Math.sin(age*4.3)
    if(!f.v && age>=7){
      f.done=true;f.cleared26=true
      if(outside42(f.contact))
        f.failed='Outside the rescue corridor'
    }
    return
  }
  const x=clamp(u.x||0,-1,1),y=clamp(u.y||0,-1,1)
  f.gear+=clamp((u.gear??0)-f.gear,-dt/5,dt/5)
  f.flaps+=clamp((u.flaps??.5)-f.flaps,-dt/7,dt/7)
  f.roll=toward(f.roll,44*x,1.85)
  // Near the water the stick commands a flare rate. After release,
  // hold part of the selected pitch as airspeed and lift bleed away.
  const flare=clamp((15-f.h)/4)
  const held=clamp(f.pitch,0,3.78)
  f.pitch=toward(f.pitch,11*y*(1-.55*flare)+flare*held*(1-Math.abs(y)),2.08)
  const speed=f.v*kt,bank=f.roll*rad
  const stallSpeed=(117-f.flaps*18)/Math.sqrt(Math.cos(bank))
  f.stall=f.v<stallSpeed || (!!f.stall && (f.v<stallSpeed+8||f.pitch>1))
  f.nearStall=!f.stall&&f.v<stallSpeed+7
  f.heading=(f.heading+dt*9.81*Math.tan(bank)/(Math.max(speed,30)*rad)+540)%360-180
  f.yaw=f.heading
  const effect=clamp(1-f.h/14)
  const trim=-4.06+.055*(f.v-147)+.55*effect
  const target=trim+f.pitch*.76-9*(1-Math.cos(bank))+wind.up-.69*f.gear+.32*(f.flaps-.5)
  f.vs=toward(f.vs,f.stall?-17+Math.min(0,f.pitch)*.2:target,f.stall?1.8:2.72)
  // Convert lost potential energy into airspeed, less parasite and
  // induced drag. A prolonged pull consumes the finite glide reserve.
  const drag=.245*(speed/74)**2+(.273+.122*f.flaps)*(74/Math.max(45,speed))**2/
    Math.cos(bank)**2+.31*f.gear+.0015*f.pitch**2+.21*(f.flaps-.5)-effect*.079
  const accel=-9.81*(f.vs-wind.up)/Math.max(speed,38)-drag
  f.accel=toward(f.accel||0,accel/kt,3.4)
  f.v=Math.max(0,f.v+dt*accel/kt)
  f.vx=speed*Math.sin(f.heading*rad)+wind.cross*kt
  f.vz=speed*Math.cos(f.heading*rad)-wind.head*kt
  f.groundSpeed=Math.hypot(f.vx,f.vz)/kt
  f.attitude=toward(f.attitude,(f.stall?-7:2.1)+f.pitch*.95,3.7)
  f.fan=((f.fan||0)+dt*1.85)%(Math.PI*2)
  const delta=f.vs<0?Math.min(dt,-f.h/f.vs):dt
  f.x+=f.vx*delta;f.z+=f.vz*delta
  f.h=Math.max(0,f.h+f.vs*delta)
  f.hullDrop=1.85*clamp(1-f.h/32)
  if(f.h>1e-6)return
  f.h=0
  f.touch=f.t
  f.entry42=f.attitude; f.course42=f.heading
  f.contact={td:f.z,offset:f.x,sink:Math.max(0,-f.vs*196.85),speed:f.v,bank:Math.abs(f.roll)}
  const fault=waterEntry42(f)||riverHazard42(f.x,0,f.z,f.roll,c.bankHit42,f)
  if(fault){strike(f,fault);return}
  f.ground=true
  f.v=f.groundSpeed;f.vs=0
}
export function hudsonReport(f){
  const m=f.contact
  const ok=!!(f.done&&m&&f.ground&&!f.failed&&!f.crash)
  const points=(limit,error,spread)=>ok?Math.round(limit*clamp(1-Math.abs(error)/spread)):0
  const rows=[
    ['Soft entry',points(320,m?.sink,680),320],
    ['Wings level',points(200,m?.bank,10),200],
    ['River centre',points(200,m?.offset,330),200],
    ['Glide distance',points(160,(m?.td||0)-aim,2100),160],
    ['Entry speed',points(120,(m?.speed||0)-134,39),120]]
  return {ok,score:rows.reduce((n,r)=>n+r[1],0),rows}
}
export function validHudson(f){
  const m=f.contact
  const between=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b
  return !!(m&&f.ground===true&&f.v===0&&f.groundSpeed===0&&f.h===0&&f.power===0&&
    between(f.gear,0,.035)&&between(f.course42,-15,15)&&between(f.entry42,2.7,12)&&
    between(m.td,-1550,2350)&&between(m.offset,-300,300)&&between(m.sink,0,640)&&
    between(m.speed,113,167)&&between(m.bank,0,8.5)&&between(f.touch,25,f.t-6.99)&&
    f.touch>=(m.td-startZ)/100&&between(f.t-f.touch,7,19)&&
    between(f.z-m.td,100,480)&&between(f.x-m.offset,-128,128)&&Math.abs(f.x)<=525)
}
