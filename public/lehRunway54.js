// Leh practice only. The ranked airport remains pinned to its score version.
// The AAI VILH AD 2.12 thresholds and the main OSM pavement independently
// identify the same strip. The red roof and the curved leg are game art.
export const strip54 = Object.freeze({
  near:Object.freeze([34+7/60+53.62/3600,77+31/60+50.99/3600]),
  far:Object.freeze([34+8/60+23/3600,77+33/60+33/3600]),
  length:2774, width:45, hdg:69, rwy:'07', way:'w23206429'
})

export function practiceAirport54(a) {
  return a.id==='IXL' ? {...a,leh54:true,rwy:strip54.rwy,hdg:strip54.hdg,len:strip54.length}:a
}

export function registration54(source,lines) {
  const [lat,lon,bearing]=source.origin
  const metres=111319.4908, east=metres*Math.cos(lat*Math.PI/180)
  const sn=Math.sin(bearing),cs=Math.cos(bearing)
  function project([a,b]){
    const e=(b-lon)*east,n=(a-lat)*metres
    return [e*cs-n*sn,e*sn+n*cs]
  }
  const [x,z]=project(strip54.near),[u,v]=project(strip54.far)
  // Check the two ends, not OSM's parallel-runway naming or drawing order.
  const match=lines.find(([kind,p,,id])=>kind==='runway'&&id===strip54.way&&p.length>=4)
  if(!match)return null
  const p=match[1]
  const gap=(i,j)=>Math.max(Math.hypot(p.at(i)-x,p.at(i+1)-z),Math.hypot(p.at(j)-u,p.at(j+1)-v))
  const error=Math.min(gap(0,-2),gap(-2,0))
  if(!(error<12))return null
  const theta=Math.atan2(u-x,v-z)
  return {x,z,theta,cos:Math.cos(theta),sin:Math.sin(theta),full:true,thresholdError:error}
}

// The compact home and orchard records are stored in the original local
// frame. Preserve their geographical positions when changing practice strips.
export function transferLots54(from,to){
  const cs=from.cos*to.cos+from.sin*to.sin, sn=to.sin*from.cos-to.cos*from.sin
  const dx=(from.x-to.x)*to.cos-(from.z-to.z)*to.sin
  const dz=(from.x-to.x)*to.sin+(from.z-to.z)*to.cos
  const degrees=Math.atan2(sn,cs)*180/Math.PI
  const cache=new WeakMap()
  return rows=>{
    if(!cache.has(rows))cache.set(rows,rows.map(row=>{
      const out=row.slice(), [x,z]=row
      out[0]=dx+x*cs-z*sn
      out[1]=dz+x*sn+z*cs
      if(out.length===6)out[5]+=degrees
      return out
    }))
    return cache.get(rows)
  }
}
