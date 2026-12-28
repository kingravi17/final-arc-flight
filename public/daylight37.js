import coordinates from './coords.js'

// Approximate solar geometry for a scripted time of day. The seed is shared
// worldwide. No device clock, location permission or online lookup is needed.
// NOAA fractional-year approximation, https://gml.noaa.gov/grad/solcalc/solareqns.PDF
const {sin,cos,atan2,hypot,acos,asin,PI}=Math
const rad=PI/180
const cache=new WeakMap()
function describe(x,y,z,heading,utcMinute,moon){
  const length=hypot(x,y,z)
  const direction=[x/length,y/length,z/length]
  const azimuth=(heading+atan2(x,-z)/rad+360)%360
  // The flight and terrain databases use positive forward. World Z is reversed.
  return {direction,elevation:asin(direction[1])/rad,azimuth,utcMinute,moon,
    east:-x/y,forward:z/y}
}
function solve(c,location,heading){
  const low=c.time==='Dusk'||c.time==='Dawn', moon=c.time==='Night'
  const date=Date.parse(c.date)
  // Non-earth scenarios and older standalone replays have no dated runway.
  if(!location||!Number.isFinite(date)||c.carrier){
    return describe(c.time==='Dawn'?370:-370,moon?380:low?142:530,-700,heading,null,moon)
  }
  const [latitude,longitude]=location
  const year=new Date(date).getUTCFullYear()
  const jan=Date.UTC(year,0)
  const a=2*PI*(date-jan)/(Date.UTC(year+1,0)-jan)
  const eq=229.18*(.000075+.001868*cos(a)-.032077*sin(a)-.014615*cos(2*a)-.040849*sin(2*a))
  const dec=.006918-.399912*cos(a)+.070257*sin(a)-.006758*cos(2*a)+
    .000907*sin(2*a)-.002697*cos(3*a)+.00148*sin(3*a)
  const lat=latitude*rad
  const seed=(Math.imul((date/86400000)|0,2654435761)>>>0)/4294967296
  const verticalOffset=sin(lat)*sin(dec), amplitude=cos(lat)*cos(dec)
  // The golden-hour slot follows the season. Day sorties avoid the zenith
  // and keep enough elevation for low winter sun on northern approaches.
  const target=(low?8+seed*3:11)*rad
  const limit=acos(Math.max(-1,Math.min(1,(sin(target)-verticalOffset)/amplitude)))
  const hour=moon?(142+seed*11)*rad:
    low?(c.time==='Dawn'?-limit:limit):
    (seed<.5?-1:1)*Math.min(limit,(23+Math.abs(seed-.5)*46)*rad)
  const utcMinute=Math.round(720-4*longitude-eq+4*hour/rad)
  const east=-cos(dec)*sin(hour)
  const north=cos(lat)*sin(dec)-sin(lat)*cos(dec)*cos(hour)
  const up=verticalOffset+amplitude*cos(hour)
  // A soft fictional moon opposite the night sun, not an ephemeris.
  const azimuth=atan2(east,north)+(moon?PI:0)-heading*rad
  const elevation=asin(Math.max(.13,Math.min(.99,moon?-up:up)))
  return describe(sin(azimuth)*cos(elevation),sin(elevation),
    -cos(azimuth)*cos(elevation),heading,utcMinute,moon)
}

export function airportLight37(c) {
  const id=c.a?.id, heading=c.a?.hdg??0
  const hit=cache.get(c)
  if(hit&&hit.id===id&&hit.date===c.date&&hit.heading===heading&&hit.time===c.time&&hit.carrier===c.carrier)
    return hit.value
  const value=solve(c,coordinates[id],heading)
  cache.set(c,{id,heading,date:c.date,time:c.time,carrier:c.carrier,value})
  return value
}
export const shadowSlopes37=airportLight37

// Three.js sphere UVs wrap at the negative X meridian. Aligning photograph
// and analytic glow here prevents a second sunset across the runway.
export function skyLongitude37([x,,z]){
  return (1+atan2(z,-x)/(2*PI))%1
}

// Base wind moves cloud banks across the approach and back along positive
// world Z. Airspeed gusts never jerk the entire cloud layer.
export function drift37(time,knots){
  const seconds=time||0
  const speed=(knots||0)*.514444
  return seconds*speed/Math.sqrt(1+(seconds*speed/2200)**2)
}

// Low-cost optical depth along the sun ray. Independent of player camera
// position. The same world-space cloud offsets also drive the visible sky.
export function cloudCover37(group,point,direction){
  const fromX=point.x-group.position.x,fromZ=point.z-group.position.z
  const dx=direction.x/direction.y,dz=direction.z/direction.y
  let transmission=1
  const banks=group.children
  for(let i=0;i<banks.length;i++){
    const b=banks[i],rise=b.position.y-point.y
    if(rise<=0)continue
    const radius=b.scale.x*.56
    const x=fromX+dx*rise-b.position.x
    if(Math.abs(x)>radius)continue
    const z=fromZ+dz*rise-b.position.z
    const weight=1-(x*x+z*z)/(radius*radius)
    if(weight>0)transmission*=1-weight*weight*(3-2*weight)*Math.min(.94,2.7*b.scale.y/b.scale.x)
  }
  return 1-transmission
}
