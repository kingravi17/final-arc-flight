// Cruise streams 24 km tiles around a moving origin. Keep one compact
// footprint per visible building section. Build a detailed grid only if the
// aircraft is close enough (including in altitude) to touch that tile.
import {obstacles} from './collision41.js'
const start = 5000
export function cityTile(capacity) {
  let used=0, index
  const items=new Float64Array(capacity*7)
  const tile={left:Infinity,right:-Infinity,near:Infinity,far:-Infinity,top:-Infinity,
    add(x,y,meshZ,h,w,d,bearing) {
      // Input uses the instance transform before cityGroup.position.z is applied.
      const z=-meshZ-start, r=(w+d)*.5, top=y+h
      tile.left=Math.min(tile.left,x-r)
      tile.right=Math.max(tile.right,x+r)
      tile.near=Math.min(tile.near,z-r)
      tile.far=Math.max(tile.far,z+r)
      tile.top=Math.max(tile.top,top)
      items.set([x,z,w,d,top,bearing,y-100],used)
      used+=7
    },
    get roof(){
      if(!index){
        index=obstacles()
        for(let i=0;i<used;i+=7)
          index.add(items[i],items[i+1],items[i+2],items[i+3],items[i+4],items[i+5],null,items[i+6])
      }
      return index.roof
    }
  }
  return tile
}

export function corridorIndex(cells,fields) {
  // Survey coordinates use local height above the airport and distance
  // from its threshold. Convert only at the boundary of the survey.
  function roof(x,z){
    let h=-Infinity
    for(const cell of cells.values()){
      const t=cell.walls
      if(t && t.top>h && x>=t.left && x<=t.right && z>=t.near && z<=t.far)
        h=Math.max(h,t.roof(x,z))
    }
    for(const field of fields)if(field.roof)
      h=Math.max(h,field.roof(x,z+start-field.origin)+field.a.elev*.3048)
    return h
  }
  roof.sweep=(from,to,profile)=>{
    let best
    const left=Math.min(from.x,to.x)-26,right=Math.max(from.x,to.x)+26
    const near=Math.min(from.z,to.z)-26,far=Math.max(from.z,to.z)+26
    const bottom=Math.min(from.h,to.h)-26
    for(const cell of cells.values()){
      const t=cell.walls
      if(!t||bottom>t.top||t.right<left||t.left>right||t.far<near||t.near>far)continue
      const hit=t.roof.sweep(from,to,profile)
      if(hit&&(!best||hit.t<best.t))best=hit
    }
    for(const field of fields)if(field.roof?.sweep){
      const dz=field.origin-start,dh=field.a.elev*.3048
      const local=p=>({x:p.x,z:p.z-dz,h:p.h-dh,heading:p.heading,attitude:p.attitude,
        pitch:p.pitch,roll:p.roll,gear:p.gear})
      const hit=field.roof.sweep(local(from),local(to),profile)
      if(hit&&(!best||hit.t<best.t))best={...hit,z:hit.z+dz,h:hit.h+dh}
    }
    return best
  }
  return roof
}
