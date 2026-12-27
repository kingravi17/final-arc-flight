import {random} from './flight.js'

// Runway stations in metres. A dispatch fixes the location and severity of
// the pools, so a slower approach reaches the same patch at a later time.
// The immutable layout may be shared by all frames of a replay.
export function waterLayout(seed) {
  const draw = random(Math.imul(seed, 2654435761))
  const width = () => 75 + Math.floor(46 * draw())
  function patch(at) {
    return Object.freeze({at, end:at + width(), depth:draw()})
  }
  const split = draw() > .5
  const first = patch(790 + Math.floor(draw() * (split ? 231 : 476)))
  const pools = [first]
  if (split) pools.push(patch(first.end + 220 + Math.floor(draw()*101)))
  return Object.freeze(pools)
}

// Only Surprise has a variable slip rate. Keep the locked-wheel factor
// separate from the pavement coefficient used by the ground integrator.
export function surfaceRate(f) {
  f.pools33 ??= waterLayout(f.surfaceSeed33)
  const pool = f.pools33.find(p => f.z < p.end)
  const inWater = !!pool && f.z >= pool.at
  const ahead = pool && !inWater ? pool.at - f.z : Infinity
  // A speed-scaled preview leaves time for the command to reach the
  // hydraulics at both ends of the high-speed part of the rollout.
  f.waterAhead33 = f.v >= 65 && ahead <= f.v * .514444 * 1.35 ? Math.ceil(ahead) : 0
  if (!inWater && f.water33) f.clearAt33 = f.t
  f.water33 = inWater
  const severity = inWater ? pool.depth : 0
  f.surfaceGrip33 = inWater ? .60 - .26*severity : 1.15
  const build = inWater ? .89 + .54*severity : f.slipRate32 - .04
  const bleed = inWater ? .49 - .18*severity : .75
  return build*f.brakePressure - bleed*(1 - f.brakePressure)
}

export function waterStatus(f) {
  if (f.waterAhead33) return 'WATER IN '+f.waterAhead33+' M'
  if (f.water33) return 'STANDING WATER'
  if (f.t-f.clearAt33 < 1.8) return 'WATER CLEAR'
  return 'WET RUNWAY'
}

export function tractionReadout(c, f) {
  if (!f.ground || f.slipRate32 == null) return ''
  const distance = Math.max(0, Math.round(c.target-f.z))
  const metric = f.skid32 > 0 ? Math.min(3,f.skid32).toFixed(1)+' S SKID'
    : Math.round(f.brakePressure*100)+'% BRK'
  return distance+' M · '+metric
}

// Bake the broken sky reflection and soft lamp streaks once. One unlit
// quad per pool keeps the existing wet-runway reflection visible below it.
// The centre lamps sit 55 cm right of the stripe every 15 m, and the edge
// lamps repeat every 46 m. Both come from the field14 runway layout.
const saturate = x => Math.max(0, Math.min(1, x))
function reflection(T, pool, night) {
  const w = 128, h = 256, rgba = new Uint8Array(w*h*4)
  const noise = random(pool.at)
  const sky = night ? [87,135,184] : [169,203,231]
  for (let j=0; j<h; j++) {
    const along = (j+.5)/h
    const z = pool.at + along*(pool.end-pool.at)
    const edge = (z%46)/46, centre = (z%15)/15
    const ripple = .18*Math.sin(z*1.1) + .13*(noise()-.5)
    for (let i=0; i<w; i++) {
      const x = 47.2*((i+.5)/w-.5)
      const variation = noise()
      const wave = Math.sin(x*.55+z*.19) + .5*Math.cos(x*.82-z*.47)
      const rim = Math.min(along,1-along) - .025*(1.5+wave)
      const mask = saturate(22*rim) * saturate((23.6-Math.abs(x))*.6)
      const outer = saturate(1-Math.abs(Math.abs(x)-22-ripple)*.64)*edge**3
      const inner = saturate(1-Math.abs(x-.55-ripple)*.86)*centre**3
      const flash = saturate((outer+inner)*(.7+variation))
      const tint = .86 + .08*wave + .12*variation
      const k = 4*(j*w+i)
      rgba[k]   = sky[0]*tint*(1-flash) + 255*flash
      rgba[k+1] = sky[1]*tint*(1-flash) + 238*flash
      rgba[k+2] = sky[2]*tint*(1-flash) + 193*flash
      rgba[k+3] = mask*(78 + 40*pool.depth + 24*variation + 104*flash)
    }
  }
  const tex = new T.DataTexture(rgba,w,h)
  tex.colorSpace = T.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

export function waterScene(T, scene, c) {
  const pools = waterLayout(c.sortie.initial.surfaceSeed33)
  const meshes = pools.map(pool => {
    const mat = new T.MeshBasicMaterial({
      map:reflection(T,pool,c.time==='Night'), transparent:true, depthWrite:false,
    })
    const quad = new T.Mesh(new T.PlaneGeometry(47.2,pool.end-pool.at),mat)
    quad.rotation.x = -Math.PI/2
    // Asphalt is at 0.25 and the paint starts at 0.281. Keep the overlay
    // between the two so the centreline and touchdown marks stay readable.
    quad.position.set(0,.275,-(pool.at+pool.end)*.5)
    scene.add(quad)
    return quad
  })
  return f => {
    for (let i=0; i<meshes.length; i++) {
      const distance = Math.abs(f.z + meshes[i].position.z)
      meshes[i].visible = distance < 620
      meshes[i].material.opacity = saturate((620-distance)/220)
    }
  }
}
