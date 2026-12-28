// Coordinate frame shared by the approach and the windsock. x points right,
// z down the runway. Cross/head are knots, vertical air is metres per second.
// This is a synthetic local wind field superimposed on the mission or live
// forecast. A fixed airport survey and simulation clock keep replays identical.
const sat = n => Math.max(0, Math.min(1, n))
function fade(n) {
  n = sat(n)
  return n*n*(3-2*n)
}
const kt = .514444
const fields = new WeakMap()
const cell = 120

function corner(m,i,j){
  const x=i*cell, z=j*cell
  const kind=m.ground(x,z)
  // Urban/wooded ground is sheltered and rough. Water is more exposed.
  const drag=kind===7 ? -.065 : kind===4 ? .23 : kind===0 ? .14 : .04
  const h=m.altitude(x,z)
  return {h,drag,dx:(m.altitude(x+90,z)-m.altitude(x-90,z))/180,
    dz:(m.altitude(x,z+90)-m.altitude(x,z-90))/180}
}
function terrain(m,x,z){
  const i=Math.floor(x/cell),j=Math.floor(z/cell)
  // Reuse neighbouring tiles for both the moving airplane and runway sock.
  // Retain at most 16 small patches per live survey, even during a diversion.
  let cache=fields.get(m)
  if(!cache){cache=[];fields.set(m,cache)}
  let q=cache.find(p=>p.i===i&&p.j===j)
  if(!q){
    q={i,j,a:corner(m,i,j),b:corner(m,i+1,j),c:corner(m,i,j+1),d:corner(m,i+1,j+1)}
    if(cache.length===16)cache.shift()
    cache.push(q)
  }
  const u=fade(x/cell-i),v=fade(z/cell-j)
  const blend=k=>(q.a[k]*(1-u)+q.b[k]*u)*(1-v)+(q.c[k]*(1-u)+q.d[k]*u)*v
  return {h:blend('h'),dx:blend('dx'),dz:blend('dz'),drag:blend('drag')}
}

export function regionalWind(w,c,x,h,z,t,strength){
  if(!strength)return w  // preserve the selectable steady-wind exercise
  // Ramp up the perturbation away from the runway. Keep weather reports
  // representative beside the touchdown zone, including on short final.
  // The reported wind already includes runway-aligned gusts. Avoid
  // applying terrain drag a second time in the cleared approach corridor.
  const away=fade(Math.hypot(Math.max(0,Math.abs(x)-75)/450,Math.max(0,-z-4600)/2100,
    Math.max(0,z-(c.a?.len||3000))/700))
  const scale=away+(1-away)*(c.real ? .24 : 0)
  if (scale===0) return w
  const m=c.geo
  const ground=h<800&&m&&typeof m.altitude==='function'&&typeof m.ground==='function'&&
    !m.enroute&&terrain(m,x,z)
  const agl=Math.max(0,h-(ground?.h||0))
  const low=1-fade(agl/390)
  const hills=c.a?.type==='mountains'
  const salt=((c.seed||0)%97)*.265+(c.a?.hdg||0)*.017
  // Advection moves each gust with the prevailing wind, so crossing the
  // field at a different speed or on another track changes its timing.
  const u=x-(c.cross||0)*kt*t, v=z+(c.head||0)*kt*t
  const a=Math.sin(u/560+v/870+salt+t*.027)
  const b=Math.cos(v/330-u/255-salt*.63+t*.051)
  const swirl=Math.sin(v/115+u/162+salt*1.9-t*.082)
  const exposure=(ground?.drag||0)*low*scale
  const speed=1-exposure
  const rough=1+Math.max(0,exposure)*2.6
  const activity=strength*scale*(hills?1.25:1)
  const terrainLift=ground?kt*(w.cross*ground.dx-w.head*ground.dz):0
  const free=fade(agl/32)
  w.cross=w.cross*speed+activity*(1.12*a+.55*b+.38*swirl*low*rough)
  w.head=w.head*speed+activity*(.94*b-.36*a-.29*swirl*low*rough)
  w.up+=free*(scale*low*2.3*Math.tanh(terrainLift/2.3)+activity*(.18*a+.12*b+.09*swirl*low*rough))
  return w
}
