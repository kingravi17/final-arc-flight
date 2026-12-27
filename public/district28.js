// Neighbourhood scale is in metres, in the same projected runway axes as
// the occupancy index and the 40 m land survey. Separate seed from flight.
import {random} from './flight.js'
import {parcelKey} from './district23.js'

const gulf = new Set(['DXB','DOH'])
const hills = new Set(['INN','PBH','ZRH','KTM','IXL'])
const port = new Set(['SFO','HND','SEA','LAX','SYD','HKG','SIN'])
const core = new Set(['BOM','DEL','BLR','CCU','MAA','HYD','JFK','LHR','CDG'])
const island = new Set(['MLE','SXM','DPS','FNC','GOI','COK'])
export function region28(c) {
  const {id}=c.a
  if (c.time==='Night') return 3
  if (gulf.has(id) || c.a.type==='desert') return 1
  if (hills.has(id) || ['CDG','LHR','FNC'].includes(id)) return 2
  return 0
}
export function districtLimits28(id) {
  if(gulf.has(id))return [1330,235,65]
  if(hills.has(id))return [360,id==='KTM'?40:22,22]
  if(island.has(id))return [395,id==='MLE'?35:28,16]
  if(port.has(id))return [1100,id==='HKG'?213:123,51]
  if(core.has(id))return [1250,id==='BOM'||id==='JFK'?181:id==='DEL'?86:103,45]
  return [746,64,33]
}

// Give developed cells a broken skyline beyond the detailed approach.
// The first pass visits neighbourhoods in a shuffled order. The second
// revisits only proven dry sites to form street fronts and setbacks.
export function populate28(c,buildings,{safe,occupied,dryFoundation,colors}){
  const {geo,a}=c
  if(c.overflight || !geo?.cover)return 0
  const {id}=a, [limit,skyline,low]=districtLimits28(id)
  const small=hills.has(id)||island.has(id)
  const seed=parcelKey(a.len,a.elev||0,id.charCodeAt(0)*147+id.charCodeAt(2))
  const rng=random(seed)
  let added=0
  const starts=[],seen=new Set()
  // Keep inland density where terrain permits it, with occasional clusters
  // on the far bank of a river, around a bend or across an airport bay.
  for(let i=0;i<9300&&starts.length<(small?230:680);i++){
    const x=(rng()-.5)*14400,z=rng()*13900-7220
    if(Math.abs(x)<1580 || (Math.abs(x)<2480 && z > -5100 && z < 3190))continue
    if(geo.ground(x,z)!==4 || !safe(x,z,480))continue
    const gx=Math.floor(x/238),gz=Math.floor(z/211),key=gx+128*gz
    if(seen.has(key))continue
    seen.add(key)
    const h=parcelKey(Math.floor(x/970),Math.floor(z/860),seed)
    const lane=-(geo.ang||0)+((h%11)-5)*.079+.097*Math.sin(x*.0021+z*.004)
    const activity=((h>>>9)&255)/255
    const commercial=!small && (activity>.82||rng()>.915)
    starts.push({x,z,cs:Math.cos(lane),sn:Math.sin(lane),lane,
      peak:commercial?skyline*(.47+.53*rng()):low*(.41+.64*rng()),
      storeys:commercial?6:1,activity})
  }
  // Bounded instanced geometry. All variants share the regular city
  // shader, facade/roof atlas, occlusion index and collision handling.
  for(let pass=0;pass<2&&added<limit;pass++){
    for(const block of starts){
      const {x:base,z:depth,cs,sn,lane,peak,storeys,activity}=block
      const count=pass?4:3
      for(let j=0;j<count;j++){
        const index=pass?j+3:j
        const u=(index%3-1)*(small?27:48)+rng()*6
        const v=index<3?0:(index<6?-54:47)*(small?.65:1)+rng()*7
        const x=base+u*cs-v*sn,z=depth+v*cs+u*sn
        if(geo.ground(x,z)!==4||Math.abs(x)<1480||!safe(x,z,442))continue
        const corner=index===1
        const w=(small?10:17)+(small?9:19)*rng(), d=(small?11:16)+(small?8:22)*rng()
        const turn=lane+(index>3&&activity<.38?.23:0)
        if(occupied(x,z,w,d,turn)||!dryFoundation(x,z,w,d,turn))continue
        const h=3.18*Math.max(storeys,Math.round(peak*(corner?.77+.23*rng():.22+.55*rng())/3.18))
        const y=geo.altitude(x,z)
        const roof=Math.max(6.4,h)
        const item=[x,z,y-3.5,w,roof+3.5,d,colors[Math.floor(rng()*colors.length)],turn]
        item.distant28=true
        buildings.push(item)
        occupied(x,z,w,d,turn,true)
        if(++added===limit)return added
      }
    }
  }
  return added
}

// Only the extra footprints beyond the original subdivision need adding.
// Subdivided old buildings already have a conservative parent volume.
export function registerInfill28(obstacles,buildings,first){
  for(let i=first;i<buildings.length;i++){
    const [x,z,y,w,h,d,,turn=0]=buildings[i]
    obstacles.add(x,z,w,d,y+h,turn)
  }
}


// Only the existing gaps between occupied lots are used. Each district has
// long avenues and short courts with turning pockets. A lane can stop partway
// across a block. No change to the building setback or parcel lookup.
export function serviceLanes28(parcels,seed){
  const paths=[],rnd=random(seed^0x512c1)
  for(let i=0;i<parcels.length;i++){
    const {x,dx,streets}=parcels[i]
    const wide=streets[0].a>5
    const kind=wide?0:1
    const bend=wide?3:1.8
    let prev=0
    for(let j=0;j<streets.length;j++){
      const {y,dy}=streets[j]
      const tail=j===streets.length-1?0:bend*(rnd()*2-1)
      const side=wide?8.4:3.1+rnd()*2.8
      const shift=(rnd()-.5)*bend*2.45
      // One continuous route down each column, joined at its exact ends.
      paths.push([x+prev,y,x+shift,y+dy*.28,x-shift,y+dy*.69,x+tail,y+dy,side,kind])
      prev=tail
      const pick=rnd()
      if(pick<.29||j===0)continue
      const reverse=rnd()<.5, dir=reverse?-1:1
      const x0=reverse?x+dx:x
      const gap=pick>.68?0:dx*(.27+.46*rnd())
      const w=gap?2.8+1.7*rnd():3.8+1.3*rnd()
      const b=(rnd()-.5)*4.4
      paths.push([x0,y,x0+dir*dx*.19,y+b,x0+dir*(dx-gap)*.75,y-b,x0+dir*(dx-gap),y+b*.45,w,gap?3:2])
    }
  }
  return paths
}

export function drawLanes28(g,parcels,seed,dry,night,crown){
  const lanes=serviceLanes28(parcels,seed),rnd=random(seed^9441)
  g.save()
  // Remove continuous black borders around every plot. The old map's alpha
  // is freed for the new network. Ground texture and yards remain intact.
  const verge=night?'#222932':dry?'#aa987a':'#797c5d'
  g.fillStyle=verge
  g.globalAlpha=.89
  for(const {x,dx,streets} of parcels){
    for(const {y,dy,a,b} of streets){
      g.fillRect(x,y,a+.2,dy)
      g.fillRect(x+dx-b,y,b+.2,dy)
      g.fillRect(x+a,y,dx-a-b,4.8)
      g.fillRect(x+a,y+dy-4.8,dx-a-b,4.8)
      if(rnd()<.68){
        const clump=2+Math.floor(rnd()*6)
        const at=x+9+rnd()*Math.max(0,dx-clump*8-23)
        for(let k=0;k<clump;k++){
          const d=6+7*rnd()
          g.drawImage(crown,at+6*k,y-d*.5+rnd()*4-1,d,d)
        }
      }
    }
  }
  g.globalAlpha=1
  g.globalCompositeOperation='destination-out'
  g.fillStyle='rgba(0,0,0,.68)'
  g.fillRect(0,0,1024,1024)
  g.globalCompositeOperation='source-over'
  g.lineJoin=g.lineCap='round'
  for(const [x,y,a,b,u,v,X,Y,w,type] of lanes){
    // Repeat the cut edge at the seam of the texture.
    const shifts=x<8||X<8?[0,1024]:x>1016||X>1016?[0,-1024]:[0]
    for(const shift of shifts){
      g.save()
      g.translate(shift,0)
      g.beginPath()
      g.moveTo(x,y)
      g.bezierCurveTo(a,b,u,v,X,Y)
      g.lineWidth=w+(type===0?3.2:1.7)
      g.strokeStyle=night?'#33333c':dry?'#c3ac8f':'#9d9787'
      g.stroke()
      g.lineWidth=w
      g.strokeStyle=night?(type===0?'#725337':'#383639'):type===0?'#5c5c59':dry?'#8a8176':type===3?'#8a816e':'#757471'
      g.stroke()
      if(type===3){
        g.beginPath()
        g.arc(X,Y,w*1.05,0,Math.PI*2)
        g.fillStyle=g.strokeStyle
        g.fill()
      }
      if(night&&type!==3){
        // Discrete spill around the kerbs. Keep real arterial lamps in
        // the independent surveyed road layer.
        for(let t=rnd()*.26+.1;t<.98;t+=.27+.27*rnd()){
          const at=(a,b,c,d)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
          const cx=at(x,a,u,X)+3,cy=at(y,b,v,Y)+1
          const r=7+rnd()*9, glow=g.createRadialGradient(cx,cy,.8,cx,cy,r)
          glow.addColorStop(0,'#fbc383')
          glow.addColorStop(.23,'#ed9344b5')
          glow.addColorStop(1,'#e9904400')
          g.fillStyle=glow
          g.fillRect(cx-r,cy-r,r*2,r*2)
        }
      }
      if(type===0){
        g.lineWidth=.75
        g.setLineDash([4,6])
        g.strokeStyle=night?'#c59756':'#c1bca3'
        g.stroke()
      }
      g.restore()
    }
  }
  g.restore()
}

