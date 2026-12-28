import {track} from './traffic.js'

// All coordinates come from the flight's runway-aligned local metre grid.
// A three-shot tour runs in the lobby or in the offline fixed-time recorder.
export const flyoverLength=10
const plans=new WeakMap()
function terminal(c){
  const a=c.a, g=c.geo
  if(g&&plans.has(g))return plans.get(g)
  let best=-1, landmark={x:-390,z:a.len*.48,y:14,reach:230}
  for(const [area,height,points] of g?.osm?.buildings||[]){
    let x=0,z=0
    for(let i=0;i<points.length;i+=2){x+=points[i];z+=points[i+1]}
    x*=2/points.length;z*=2/points.length
    if(z<10 || z>a.len || Math.abs(x)>1480 || Math.abs(x)<145)continue
    // Prefer large halls facing the active strip near its midfield.
    const score=area/(1+Math.abs(z-a.len*.53)/850+Math.abs(x)/1700)
    if(score<=best)continue
    best=score
    const floor=g.altitude(x,z)
    const h=Math.min(48,Math.max(6,height>5?height:Math.sqrt(area)*.089))
    landmark={x,z,y:floor+h*.61,reach:Math.min(530,Math.max(180,Math.sqrt(area)*1.64))}
  }
  if(g)plans.set(g,landmark)
  return landmark
}

export function flyoverPose(c,seconds){
  const t=((seconds%flyoverLength)+flyoverLength)%flyoverLength
  const hall=terminal(c), side=Math.sign(hall.x)
  if(t<3.25){
    const u=t/3.25, eyeX=-side*(581-u*195),eyeZ=-1020+u*425
    return {shot:'approach',fov:40,eye:[eyeX,439-u*72,eyeZ],aim:[side*60,45,645+u*112]}
  }
  if(t<6.5){
    const u=t/3.25
    const r=hall.reach,x=hall.x-side*r,z=hall.z+(u-.58)*r*.71
    const y=Math.max(hall.y+r*(.37-.08*u),(c.geo?.altitude(x,z)||0)+92)
    return {shot:'terminal',fov:39,eye:[x,y,z],aim:[hall.x,hall.y,hall.z+(u-.5)*r*.23]}
  }
  // Follow the same aircraft and contact time as airport traffic mode 6.
  const u=(t-6.5)/3.5, clock=3.65+t-6.5
  const plane=track(clock-6)
  return {shot:'flare',clock,fov:34,
    eye:[-side*(26-8*u),plane.y+10-u*3.6,plane.z-42-u*9],
    aim:[0,plane.y+5.7,plane.z+2]}
}

export function flyoverCamera(camera,pose,aspect){
  camera.near=pose.shot==='flare'?1:4
  camera.fov=pose.fov+Math.max(0,Math.min(22,(1.5-aspect)*26))
  const [x,y,z]=pose.eye,[u,v,w]=pose.aim
  // Move the chase camera back along the same axis on narrow phones.
  // Keep both wing tips visible without changing the flight path or clock.
  const widen=pose.shot==='flare'?Math.min(.95,Math.max(0,.85/aspect-1)):0
  camera.position.set(x+(x-u)*widen,y+(y-v)*widen,-z-(z-w)*widen)
  camera.lookAt(u,v,-w)
}
