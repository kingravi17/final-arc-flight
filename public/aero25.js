import speeds from './wingData25.js'
// The GPU sweep samples 9 flap, 5 spoiler and 7 slip settings. Interpolate
// independently across the three axes before applying the bank load factor.
const bound=(n,limit)=>Math.max(0,Math.min(n,limit))
const mix=(a,b,k)=>a+(b-a)*k
export function envelope25(f) {
  const flap=bound(f.flaps??1,1)*8, brake=bound(f.spoiler||0,1)*4, yaw=bound(Math.abs(f.slip||0),6)
  const i=Math.min(7,flap|0), j=Math.min(3,brake|0), k=Math.min(5,yaw|0)
  const n=i*35+j*7+k
  const along=base=>mix(speeds[base],speeds[base+1],yaw-k)
  const area=base=>mix(along(base),along(base+7),brake-j)
  const raw=.01*mix(area(n),area(n+35),flap-i)
  const rho=bound(f.rho??1.225,1.6)||1.225
  const stallKt=raw*Math.sqrt(1.225/(Math.max(.6,rho)*Math.cos(bound(Math.abs(f.roll||0),75)*Math.PI/180)))
  return {stallKt,safeKt:stallKt+5}
}
