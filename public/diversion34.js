import {centres45,metro45} from './metro45.js'
// Airport and city surveys meet on the same world lattice as the rolling
// diversion mesh. Outside both patches the relief remains illustrative.
const edge = 7680, pitch = 192
const extent = (x,z) => Math.max(Math.abs(x), Math.abs(z))
const blend = value => {
  const k = Math.max(0, Math.min(1,value))
  return k*k*(3-2*k)
}

// Install before merge44 rotates/translates the runway frame. The city
// latitude and airport latitude have slightly different longitude scales.
export function relief46(m,grid) {
  const centre=centres45[m.id]
  if(!centre || !grid || grid.length!==161*161)return null
  const origin=metro45(m), c=Math.cos(m.ang), s=Math.sin(m.ang)
  const scale=111320/111319.4908
  const eastScale=scale*Math.cos(centre[0]*Math.PI/180)/Math.cos(m.lat*Math.PI/180)
  return (x,z,base,sea)=>{
    const dx=x-origin.x,dz=z-origin.z
    if(Math.abs(dx)>11000 || Math.abs(dz)>11000)return base
    const east=(dx*c+dz*s)*eastScale,north=(dz*c-dx*s)*scale
    const r=extent(east,north)
    if(r>=edge)return base
    const u=80+east/96,v=80-north/96
    const i=Math.min(159,Math.floor(u)),j=Math.min(159,Math.floor(v))
    const a=u-i,b=v-j,p=i+j*161
    const msl=(grid[p]*(1-a)+grid[p+1]*a)*(1-b)+(grid[p+161]*(1-a)+grid[p+162]*a)*b
    const h=msl+sea
    return r<=6500?h:h+(base-h)*blend((r-6500)/(edge-6500))
  }
}

// Interpolate in the final registered runway frame, using exactly the
// diagonal and spacing used by fringeGrid and streamed building foundations.
export function lattice46(vertex) {
  return (x,z)=>{
    if(extent(x,z)<=edge)return vertex(x,z)
    const i=Math.floor(x/pitch)*pitch,j=Math.floor(z/pitch)*pitch
    const u=(x-i)/pitch,v=(z-j)/pitch
    if(!u&&!v)return vertex(i,j)
    const b=vertex(i+pitch,j),c=vertex(i,j+pitch)
    return u+v<=1
      ? (1-u-v)*vertex(i,j)+u*b+v*c
      : (u+v-1)*vertex(i+pitch,j+pitch)+(1-v)*b+(1-u)*c
  }
}

export function extendSurvey(a, altitude, ground, city=null) {
  const mountain = a.type === 'mountains', desert = a.type === 'desert'
  const shore = a.type === 'coast' || a.type === 'island'
  const sea = -a.elev*.3048
  const phi = a.len*.008 + a.hdg*.017
  const scale = mountain ? 1880 : desert ? 133 : shore ? 74 : 90
  // World-anchored folds, not a repeated or stretched copy of a city.
  function vertex(x,z) {
    const d = extent(x,z)
    if (d <= edge) return altitude(x,z)
    const broad = Math.cos(z*.00072 - x*.00013 + phi)
    const crest = Math.sin(x*.00048 + z*.00028 + broad*1.63)
    const detail = Math.sin(x*.0022 - z*.003 + phi + crest)
    const ridge = .45 + broad*.21 + .31*crest + detail*.09
    const elevation = mountain ? scale*ridge :
      shore ? sea + scale*(ridge - (a.type === 'island' ? .81 : .42)) :
      scale*ridge
    const base = Math.max(shore ? sea : sea+.5,elevation)
    const target = city ? city(x,z,base,sea) : base
    if (d >= edge+2304) return target
    const from = altitude(x*edge/d,z*edge/d)
    return from+(target-from)*blend((d-edge)/2304)
  }
  const height=lattice46(vertex)
  function type(x,z) {
    if (extent(x,z)<=edge) return ground(x,z)
    return shore && height(x,z) <= sea+.1 ? 7 : desert ? 5 : mountain ? 0 : 2
  }
  return {altitude:height,ground:type,extended34:true,...(city?{vertex46:vertex}:{})}
}

// A fixed number of vertices forms a rolling window. Moving one cell
// resamples just one new row or column. No chunk cache grows over time.
export function fringeGrid(c) {
  const limit = c.route && c.geo && c.route.sample ? 15360 : c.geo ? edge :
    ['island','coast'].includes(c.a.type) ? 10368 : 8832
  const half=58,stride=2*half+1
  const vertices = stride*stride
  const positions = new Float32Array(vertices*3)
  const colours = new Float32Array(vertices*3)
  const indices = new Uint16Array((stride-1)**2*6)
  const sea = ['island','coast'].includes(c.a.type)
  const dry = c.a.type === 'desert'||c.a.id==='IXL'
  const night = c.time === 'Night', dusk = c.time === 'Dusk'
  const green = c.a.id==='IXL'?[.156,.119,.074]:dry ? [.53,.36,.19] : [.126,.207,.112]
  const rock = c.a.id==='IXL'?[.25,.177,.112]:dry ? [.7,.53,.35] : [.35,.32,.262]
  const water = [.017,.153,.217]
  const strength = night ? [.06,.085,.21] : dusk ? [.93,.52,.5] : [1,1,1]
  const key = n => ((n%stride)+stride)%stride
  let lastX, lastZ, updates = 0
  function point(i,j) {
    const x=i*pitch, z=j*pitch, d=extent(x,z)
    const k=3*(key(i)+key(j)*stride)
    if (positions[k]===x && positions[k+2]===-z) return
    positions[k]=x
    positions[k+2]=-z
    if (d<limit-pitch) return
    updates++
    const wet = c.geo ? c.geo.ground(x,z)===7 : sea
    const h = c.geo?.altitude(x,z) ?? (wet ? -3 : 0)
    // Tuck a narrow seam under the higher-detail central survey.
    positions[k+1]= h - (d < limit ? 30 : 0)
    const rockMix = blend((h-330)/920)
    const tint = .85+.13*Math.cos(i*.29+j*.18)+.09*Math.sin(i*.72-j*.45)
    for(let channel=0;channel<3;channel++) {
      const land = green[channel]+(rock[channel]-green[channel])*rockMix
      colours[k+channel] = (wet ? water[channel] : land) * tint * strength[channel]
    }
  }
  // Fill the leading rows over several frames before the aircraft reaches
  // the boundary. Teleports and ordinary cell crossings are synchronous.
  let cursor = -half
  function advance(f) {
    updates=0
    // Anchor the ring to the airport on mountain finals, giving the
    // arriving camera over 15 km of forward visibility on the same
    // 117 x 117 vertex budget. Recenter progressively on diversions.
    const follow=c.a.type==='mountains'?blend((extent(f.x,f.z)-4700)/8300):1
    const x=Math.round(f.x*follow/pitch), z=Math.round(f.z*follow/pitch)
    if (cursor<=half && extent(f.x,f.z)<limit-1000) {
      for(let n=0;n<6 && cursor<=half;n++,cursor++)
        for(let i=x-half;i<=x+half;i++)point(i,z+cursor)
      if(cursor<=half)return null
    }
    cursor=half+1
    if(x===lastX && z===lastZ)return null
    lastX=x
    lastZ=z
    let n=0
    for(let j=z-half;j<=z+half;j++) {
      const row=key(j)*stride, next=key(j+1)*stride
      for(let i=x-half;i<=x+half;i++) {
        point(i,j)
        if(i===x+half || j===z+half || extent(i+.5,j+.5)*pitch < limit-pitch)continue
        const a=key(i), b=key(i+1)
        indices[n++]=row+a
        indices[n++]=row+b
        indices[n++]=next+a
        indices[n++]=row+b
        indices[n++]=next+b
        indices[n++]=next+a
      }
    }
    return n
  }
  return {positions,colours,indices,advance,get updates(){return updates}}
}

// One additional draw call only on diversions, using shared typed arrays.
// Existing releaseScene disposes this mesh and its material on field change.
export function followTerrain(T,scene,c,coat) {
  if (c.sector===1 || c.carrier) return
  const reach = c.route && c.geo && c.route.sample ? 12500 :
    c.geo?.extended34 && c.a.type === 'mountains' ? -1 : 5080
  let grid,mesh,geometry
  return f=>{
    const far=extent(f.x,f.z)>reach
    if (!far) {
      if(mesh)mesh.visible=false
      return
    }
    if(!grid) grid=fringeGrid(c)
    const count=grid.advance(f)
    if (count!==null) {
      if (!mesh) {
        geometry=new T.BufferGeometry()
        geometry.setAttribute('position',new T.BufferAttribute(grid.positions,3))
        geometry.setAttribute('color',new T.BufferAttribute(grid.colours,3))
        geometry.setIndex(new T.BufferAttribute(grid.indices,1))
        mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({
          flatShading:true,vertexColors:true,side:T.DoubleSide,
        }))
        mesh.name='Diversion ground'
        mesh.receiveShadow=true
        scene.userData?.metro45?.apply(mesh.material)
        if(c.a.type==='mountains')coat?.(mesh.material,c)
        mesh.frustumCulled=false
        scene.add(mesh)
      }
      geometry.attributes.position.needsUpdate=true
      geometry.attributes.color.needsUpdate=true
      geometry.index.needsUpdate=true
      geometry.setDrawRange(0,count)
    }
    if (mesh) mesh.visible=true
  }
}

// The tower remains fixed around the airfield. Beyond its practical lens
// range blend into a trailing observation camera on the same sight line.
export function trackTower(camera,jet,limit=4850) {
  const range=camera.distanceTo(jet)
  if(range<=limit)return
  const ratio=(range-limit)/limit
  const hold=(limit+limit*.27*Math.tanh(ratio/.27))/range
  const lift=blend(ratio)
  camera.x=jet.x+(camera.x-jet.x)*hold
  camera.z=jet.z+(camera.z-jet.z)*hold
  camera.y=(jet.y+(camera.y-jet.y)*hold)*(1-lift)+(jet.y+210)*lift
}
