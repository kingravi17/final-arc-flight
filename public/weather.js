import {airportLight37} from './daylight37.js'
import { landscape } from './landscape.js'
import { facade, cityProfile, skyline } from './skyline.js'
import {
  woodland,
  routeWoodland,
  geology,
  patchRows,
  prioritize,
  refinePatch,
} from './relief.js'
import { position, routeHeight } from './earth.js'
import coords from './coords.js'
import {cityKit, nearestKit, parcelKey, routeModel} from './district23.js'
import {cityTile, corridorIndex} from './corridor41.js'
import { noiseSource } from './terrain.js'
import * as T from './three.js'
import { random, clamp } from './flight.js'

export function atmosphere(c, scene, texture) {
  const seed=(c.a.len+45)^Math.imul(c.seed|0,1597334677)
  const r=random(seed), noise=noiseSource(seed)
  const night=c.time==='Night', gold=['Dusk','Dawn'].includes(c.time)
  const storm=['Rain','Storm'].includes(c.vis), cruise=c.sector===1
  const [sunX,sunY]=airportLight37(c).direction
  const deck=storm?720:c.vis==='Fog'?780:c.vis==='Haze'?1020:c.wet?890:1280
  const group=new T.Group()
  // Three independently shaped cloud profiles with the same aggregate
  // texture budget as the previous single sprite. Directional noise samples
  // give the sunlit edges a warm rim and leave cool shadows in the troughs.
  const layers=[0,1,2].map((index)=>{
    const cloud=texture(224,90,(g,w,h)=>{
      const im=g.createImageData(w,h)
      const feather=(i,size)=>{
        const t=clamp((Math.min(i,size-1-i)/size-.015)/.14)
        return t*t*(3-2*t)
      }
      for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
        const x=i/w,y=j/h,k=4*(i+w*j)
        const u=x*(8+index*1.9)+index*37,v=y*(4+index*.6)
        const a=noise(u,v),lit=noise(u+.28*sunX,v-.12-.22*sunY)
        const base=.63+.06*index
        const edge=.64-3.3*(x-.5)**2-(y-base)**2*(y>base?26:2.8)+1.55*(a-.5)
        const alpha=clamp(edge*2.7)*feather(i,w)*feather(j,h)
        const rim=clamp(1-Math.abs(edge-.26)*3.8)*clamp(.89-y+.6*sunX*(x-.5))
        const light=clamp(.83+.84*(a-lit)+.55*(.47-y)+rim*.26+.13*sunX*(x-.5),.4,1)
        im.data[k]=light*255
        im.data[k+1]=light*238+17
        im.data[k+2]=light*201+54-rim*(gold?32:9)
        im.data[k+3]=alpha*(index===2?181:215)
      }
      g.putImageData(im,0,0)
    })
    return new T.SpriteMaterial({map:cloud,transparent:true,depthWrite:false,
      color:night?0x27354a:storm?0x8692a1:gold?0xffd3b1:0xffffff})
  })
  // Low, dense banks below softer high wisps. Preserve the long route
  // cloud count and placement envelope used by cruise recycling.
  const count=cruise?88:storm||c.wet?38:c.vis==='Clear'?26:32
  for(let i=0;i<count;i++){
    const layer=i%3, s=new T.Sprite(layers[layer])
    const size=780+r()*1840
    s.scale.set(size,size*(layer===2?.15+r()*.09:.24+r()*.18),1)
    const floor=deck+(layer===2?950:0)+r()*510
    s.position.set((r()-.5)*12500, floor+s.scale.y*.24, -(r()*(cruise?26000:13000)-6100))
    if(cruise){
      s.position.x*=11
      s.position.z=s.position.z*7+40000
      s.position.y*=2.2
      s.scale.multiplyScalar(5)
    }
    group.add(s)
  }
  group.userData.layers=layers
  scene.add(group)
  return group
}

export function valley(c, scene, texture, sky, clouds) {
  const route = c.route,
    night = c.time === 'Night'
  const material = night
    ? new T.MeshBasicMaterial({ vertexColors: true })
    : new T.MeshLambertMaterial({ vertexColors: true })
  geology(c, material, texture, true, sky.material.map)
  const cells = new Map(),
    group = new T.Group()
  scene.add(group)
  // Stream the surveyed city on both sides of each scene change. Keep
  // each live tile and its collision data synchronized on swaps and unload.
  const nearFields = []
  if (route.length > 41000) {
    if (route.originGeo)
      nearFields.push({ origin: 0, a: route.from, geo: route.originGeo })
    if (route.destGeo)
      nearFields.push({ origin: route.length, a: route.to, geo: route.destGeo })
  }
  const clip = { value: new T.Vector2(-1, -1) }
  if (nearFields.length) {
    const shaderBase = material.onBeforeCompile
    material.onBeforeCompile = (shader) => {
      shaderBase(shader)
      shader.uniforms.airportExtent = clip
      shader.fragmentShader =
        'uniform vec2 airportExtent;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
      if(abs(arcSurface.x)<9400. && (abs(arcSurface.z)<airportExtent.x || abs(arcSurface.z+${route.length.toFixed(1)})<airportExtent.y))discard;
      #include <color_fragment>`,
        )
    }
    material.customProgramCacheKey = () => 'route-fields-' + route.length
  }
  function survey(field) {
    const root = new T.Group(),
      { a, origin } = field
    const local = { ...c, geo: { ...field.geo }, a, overflight: true }
    const boxes = [],
      towers = [],
      trees = []
    const water = texture(8, 8, (g) => {
      g.fillStyle = '#245672'
      g.fillRect(0, 0, 8, 8)
    })
    landscape(
      local,
      root,
      texture,
      boxes,
      towers,
      trees,
      [],
      water,
      sky.material.map,
    )
    function batch(list, geom, mat) {
      if (!list.length) return
      const m = new T.InstancedMesh(geom, mat, list.length)
      list.forEach(([x, z, y, w, h, d, col, turn = 0], i) => {
        transform.position.set(x, y + h * 0.5, -z)
        transform.rotation.y = turn
        transform.scale.set(w, h, d)
        transform.updateMatrix()
        m.setMatrixAt(i, transform.matrix)
        m.setColorAt(i, color.setHex(col))
      })
      root.add(m)
    }
    field.roof = local.geo.roof
    skyline(local, towers, batch, sky.material.map)
    batch(
      boxes.filter((b) => b[4] > 3),
      new T.BoxGeometry(),
      new T.MeshLambertMaterial(),
    )
    woodland(local, trees, batch)
    root.position.set(0, a.elev * 0.3048, -origin)
    group.add(root)
    return root
  }
  function release(field) {
    const resources = new Set()
    group.remove(field.mesh)
    field.mesh.traverse((mesh) => {
      resources.add(mesh.geometry)
      if (mesh.isInstancedMesh) resources.add(mesh)
      for (const material of [mesh.material].flat()) {
        if (!material) continue
        resources.add(material.userData.grain)
        resources.add(material.map)
        resources.add(material.bumpMap)
        resources.add(material)
      }
    })
    for (const resource of resources) resource?.dispose()
    field.mesh = field.roof = null
  }
  const cityMaterial = facade(c,false,sky.material.map)
  const cityBox = cityProfile()
  // Keep shared resources reachable for scene teardown, including over empty ocean.
  const cityResources = new T.Mesh(cityBox, cityMaterial)
  cityResources.visible = false
  group.add(cityResources)
  const transform = new T.Object3D(),
    color = new T.Color()
  const size = 24000
  // Put the centreline through the middle of a patch. Shift the destination
  // block to encompass the entire airport and final approach in one mesh.
  const offset = (route.length - 5000) % size
  const colAt = (x) => Math.floor(x / size + 0.5)
  const rowAt = (s) => Math.floor((s - offset) / size + 0.5)
  const sand = route.to.id === 'IXL' || route.to.type === 'desert'
  const palette = [
    0x375334,
    0x777955,
    0x85895e,
    0x8e875d,
    0x837c77,
    sand ? 0xc59f74 : 0xae9a7b,
    0xd6e3e8,
    0x25768a,
    0x4d725c,
    0x173f34,
    0x758a58,
  ].map((hex) => new T.Color(hex))
  const seasonal = new T.Color()
  const airport = route.to
  const destinationKey = '0:' + rowAt(route.length)
  const field = route.destGeo

  // Group settlements once on a stable grid. Per-tile randomness is independent of camera order.
  const buckets = new Map()
  for (const city of route.cities || []) {
    const key = colAt(city.x) + ':' + rowAt(city.s)
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(city)
  }
  const settlement = new WeakMap(), airportKit = cityKit(airport.id)
  function cityBlock(cell, fine) {
    const cities = buckets.get(cell.key) || []
    const blocks = []
    let instances = 0
    // Stable local keys prevent coarse/fine transitions or other plots cut
    // by the water mask from silently changing a building's plan and colour.
    function plot(x,y,z,h,w,kit,key) {
      const design = routeModel(kit,key,h)
      blocks.push([x,y,z,h,w,kit,key,design])
      instances += design.length
    }
    // Lightweight silhouettes for the destination's mapped urban areas. These
    // are visible on long final while the detailed airfield is still hidden.
    if (field && cell.key === destinationKey) {
      const local = random(airport.len + 215)
      const seaLevel = airport.elev * 0.3048
      for (
        let i = 0;
        i < 3200 &&
        !nearFields.some((t) => t.origin > 0) &&
        blocks.length < 630;
        i++
      ) {
        const x = 10400 * (local() - 0.5),
          z = 11600 * (local() - 0.5)
        if (Math.abs(x) < 290 || field.ground(x, z) !== 4) continue
        const h = 8 + local() ** 3 * 58
        plot(x,seaLevel + field.altitude(x,z),-route.length-z,h,
          21+local()*45,airportKit,parcelKey(x,z,airportKit.seed))
      }
      // The threshold lights stay visible through the change of scenery.
      for (let z = -600; z < airport.len; z += 80) {
        for (const side of [-1, 1]) {
          instances++
          blocks.push([
            side * (z < 0 ? 12 : 32),
            seaLevel,
            -route.length - z,
            6,
            9,
          ])
        }
      }
    }
    for (const city of cities) {
      let site=settlement.get(city)
      if(!site){
        const {lat,lon}=position(route,city.s,city.x)
        const seed=parcelKey(lat*1000,lon*1000,city.pop)
        site={kit:nearestKit(coords,lat,lon),seed}
        settlement.set(city,site)
      }
      const rnd = random(site.seed)
      const radius = clamp(Math.sqrt(city.pop) * 3, 500, 13000)
      const n = clamp(Math.floor(radius / 32), 16, 240)
      // The distant group is a subset of the close group.
      for (let j = 0; j < (fine ? n : Math.ceil(n / 4)); j++) {
        const a = rnd() * Math.PI * 2,
          b = radius * rnd() ** 0.67
        const x = city.x + Math.cos(a) * b,
          s = city.s + Math.sin(a) * b
        const h = 19 + rnd() ** 3 * (city.pop > 500000 ? 205 : 61),
          w = 48 + rnd() * 93
        const sample = route.sample(x, s)
        if (
          sample.sea ||
          (sample.h < 85 &&
            sample.colors?.[sample.n + 2] > sample.colors?.[sample.n] + 26)
        )
          continue
        const y = routeHeight(route, x, s, sample.h)
        if (
          y >= 1 &&
          (Math.min(Math.abs(s), Math.abs(route.length - s)) > 7800 ||
            Math.abs(x) > 7200)
        )
          plot(x,y,-s,h,w,site.kit,parcelKey(j,city.pop,site.seed))
      }
      if (blocks.length > 600) break
    }
    if (!blocks.length) return
    const mesh = new T.InstancedMesh(cityBox, cityMaterial, instances)
    cell.walls = cityTile(instances)
    let i=0
    function wing(x,y,z,h,w,d,rotation,tint,solid=true){
      if(solid)cell.walls.add(x,y,z,h,w,d,rotation)
      transform.position.set(x,y+h*.5-50,z)
      transform.scale.set(w,h+100,d)
      transform.rotation.y=rotation
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
      mesh.setColorAt(i++,color.setHex(tint))
    }
    for(const [x,y,z,h,w,kit,key,design] of blocks){
      if(!kit){
        wing(x,y,z,h,w,5,0,0xfff0af,false)
        continue
      }
      const depth = w*(.54+((key>>>17)&127)*.00356)
      const bearing=Math.sin(x*.0003+z*.00006)*.5+((key>>>15)&3)*Math.PI*.5
      const cos=Math.cos(bearing),sin=Math.sin(bearing)
      const palette=h>72 && (key&32) ? kit.glass : kit.walls
      const paint=(key>>>24)%palette.length
      for(let j=0;j<design.length;j++){
        const [u,v,sw,sd,rise]=design[j]
        wing(x+u*w*cos+v*depth*sin,y,z+v*depth*cos-u*w*sin,
          h*rise,w*sw,depth*sd,bearing,palette[(paint+j)%palette.length])
      }
    }
    return mesh
  }
  function remove(cell) {
    if (cell.city) {
      group.remove(cell.city)
      cell.city.dispose()
      cell.city = cell.walls = null
    }
    if (cell.ground) {
      group.remove(cell.ground)
      cell.ground.geometry.dispose()
    }
  }
  // Keep the coarse tile and its buildings in the scene until the replacement
  // is complete. Swapping halfway through a cloud or route update opened gaps.
  function* buildRows(cell, fine) {
    const low = cell.ground?.geometry
    let missing = false, rugged = false
    const cols = []
    const terminal = field && cell.key === destinationKey
    // Surveyed arrivals require 21,025 samples. Their first pass is a regular
    // coarse tile, followed by the fine surface while still beyond the horizon.
    const geo = yield* patchRows(
      cell.x,
      cell.z,
      size,
      12,
      fine,
      (x, z, i) => {
        const s = -z,
          q = route.sample(x, s),
          a = q.colors,
          n = q.n
        if (i < 0) return routeHeight(route, x, s, q.h)
        if (q.missing) missing = true
        if (q.h > 1040) rugged = true
        const k = q.sea
          ? [24, 69, 103]
          : a
            ? [a[n] * 0.79, a[n + 1] * 0.86, a[n + 2] * 0.78]
            : [104, 132, 94]
        color.setRGB(k[0] / 255, k[1] / 255, k[2] / 255, T.SRGBColorSpace)
        if (route.originGeo && Math.abs(s) < 18000 && Math.abs(x) < 12900) {
          const land = route.originGeo.ground(x, s)
          const weight =
            clamp((18000 - Math.abs(s)) / 8400) *
            clamp((12900 - Math.abs(x)) / 4800)
          const frontier = clamp(
            (Math.max(Math.abs(s), Math.abs(x)) - 7300) / 3300,
          )
          seasonal
            .copy(palette[land] || palette[2])
            .lerp(
              palette[route.from.type === 'desert' ? 5 : 2],
              frontier * 0.69,
            )
          color.lerp(seasonal, weight)
        }
        if (field) {
          const d = route.length - s
          const weight = clamp(
            (9360 - Math.max(Math.abs(d), Math.abs(x))) / 1520,
          )
          if (weight > 0) {
            const cover = field.ground(x, -d)
            seasonal.copy(palette[cover] || palette[2])
            if (Math.abs(x) < 100 && d < 0 && d > -airport.len)
              seasonal.setHex(0x34363c)
            if (Math.abs(d) > 7680) seasonal.lerp(palette[sand ? 5 : 2], 0.63)
            color.lerp(seasonal, weight)
          }
        }
        if (night) color.multiplyScalar(0.07)
        cols.push(color.r, color.g, color.b)
        return routeHeight(route, x, s, q.h)
      },
      false,
      terminal ? 12 : cell.rugged ? 6 : 3,
    )
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    if (fine) yield
    remove(cell)
    cell.missing = missing
    cell.rugged ||= rugged
    cell.blend = fine && low && !cell.fine ? refinePatch(geo, low) : null
    cell.ground = new T.Mesh(geo, material)
    group.add(cell.ground)
    cell.fine = fine
    cell.city = cityBlock(cell, fine)
    if (cell.city) group.add(cell.city)
  }
  function cover(cell) {
    const rows = buildRows(cell, false)
    while (!rows.next().done) { /* 13 × 13 samples for immediate coverage */ }
  }
  let pending = null
  const cloudOrigins = clouds.children.map((cloud) => cloud.position.z)
  let anchor = '',
    lastVersion = -1
  const corridor = corridorIndex(cells,nearFields)
  function update(f) {
    if(c.geo && c.sector===1)c.geo.roof=corridor
    group.position.z = f.s
    route.advance?.(f.s)
    for (const field of nearFields) {
      const nearby =
        Math.abs(f.s - field.origin) < Math.min(route.length * 0.49, 26500)
      if (!nearby && field.mesh) release(field)
      if (nearby && !field.mesh) field.mesh = survey(field)
      clip.value[field.origin === 0 ? 'x' : 'y'] = nearby ? 9400 : -1
    }
    // Wrap each distant cloud beyond the fog horizon. Moving a complete bank at
    // tile boundaries caused large jumps during a long accelerated flight.
    for (let k = 0; k < cloudOrigins.length; k++) {
      const delta = f.s + cloudOrigins[k]
      clouds.children[k].position.z =
        delta - 182000 * Math.round(delta / 182000)
    }
    const row = rowAt(f.s),
      col = colAt(f.x)
    const version = route.version || 0
    const o = col + ':' + row
    if (o === anchor && lastVersion === version) return
    anchor = o
    const priorVersion = lastVersion
    lastVersion = version
    if (pending && version !== priorVersion && pending.cell.missing) pending = null
    for (const [key, cell] of cells) {
      if (Math.abs(cell.row - row) > 4 || Math.abs(cell.col - col) > 4) {
        remove(cell)
        cells.delete(key)
      } else if (cell.ground && cell.missing && lastVersion !== priorVersion)
        cell.dirty = true
    }
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const key = col + i + ':' + (row + j)
        if (cells.has(key)) continue
        const cell = {
          key,
          row: row + j,
          col: col + i,
          x: (col + i) * size,
          z: -(row + j) * size - offset,
          radius: 17000,
        }
        cells.set(key, cell)
        if (Math.abs(i) <= 1 && Math.abs(j) <= 1) cover(cell)
      }
  }
  const trees = routeWoodland(
    c,
    group,
    (x, s) => cells.get(colAt(x) + ':' + rowAt(s)),
    size,
  )
  scene.userData.refine = (f, camera) => {
    trees?.(f)
    for (const cell of cells.values()) if (cell.blend?.()) cell.blend = null
    const front = prioritize(cells.values(), camera, f.s, 120000)
    const high = new Set(
      front.filter((cell) => cell.priority < 45500).slice(0, 8),
    )
    // Camera rotation may reveal distant cells. Complete coverage before
    // sharpening, but never schedule four coarse tiles and a refinement burst
    // on the same frame just because the first tasks happened to be cheap.
    const until = performance.now() + 1.25
    let budget = 4
    for (const cell of front) {
      if (!cell.ground || cell.dirty) {
        cell.dirty = cell.missing = false
        if (cell === pending?.cell) pending = null
        cover(cell)
        if (--budget <= 0 || performance.now() >= until) return
      }
    }
    for (const cell of cells.values()) {
      if (
        cell.key !== destinationKey &&
        cell.fine &&
        !high.has(cell) &&
        cell.priority > 59000
      ) {
        cover(cell)
        return
      }
    }
    if (pending && cells.get(pending.cell.key) !== pending.cell) pending = null
    if (!pending) {
      // Give the arrival terrain priority well before it fills the windshield,
      // even if a tower or orbit camera is looking away from the destination.
      const dest = field && cells.get(destinationKey)
      const cell = dest?.ground && !dest.fine && !dest.dirty
        ? dest
        : [...high].find((candidate) => !candidate.fine)
      if (cell) pending = { cell, rows: buildRows(cell, true) }
    }
    if (!pending) return
    do {
      if (pending.rows.next().done) {
        pending = null
        break
      }
    } while (performance.now() < until)
  }
  return {
    sky,
    clouds,
    update,
    sock: new T.Group(),
    papi: [],
    glow: null,
    silhouette: null,
  }
}
