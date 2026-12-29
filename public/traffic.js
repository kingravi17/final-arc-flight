import {taxi44} from './bridges44.js'
import {standOps} from './ramp20.js'
import * as T from './three.js'
import { airliner } from './airframe.js'
import { fleet } from './fleet.js'
const pi = Math.PI,
  clamp = (x) => Math.max(0, Math.min(1, x))
const radius = 29,
  turn = (pi * radius) / 8,
  exit = 230 + 24 * 36,
  entry = 108
// Times relative to wheels down. Ground track uses continuous tangents through both exits.
export const lineup = 24 + turn + (exit - entry) / 8 + turn
export function track(t, side = 1) {
  let z,
    x = 0,
    y = 0,
    pitch = 0,
    angle = 0,
    gear = 1,
    braking = false,
    phase
  if (t < 0) {
    phase = 'Final'
    z = 230 + t * 64
    y = t < -3 ? (-t - 1.5) * 3.34 : t * t * 0.55667
    pitch = 2 + 3 * clamp(1 + t / 3)
  } else if (t < 24) {
    phase = 'Rollout'
    z = 230 + 64 * t - (56 / 48) * t * t
    pitch = 5 * clamp(1 - t / 3)
    braking = true
  } else if (t < lineup) {
    phase = 'Taxi'
    if (t < 24 + turn) {
      angle = ((t - 24) * 8) / radius
      x = radius * (1 - Math.cos(angle))
      z = exit + radius * Math.sin(angle)
    } else if (t < lineup - turn) {
      x = 2 * radius
      z = exit - (t - 24 - turn) * 8
      angle = pi
    } else {
      angle = 2 * pi - ((lineup - t) * 8) / radius
      x = radius * (1 - Math.cos(angle))
      z = entry + radius * Math.sin(angle)
    }
  } else {
    const s = t - lineup,
      b = Math.max(0, s - 18)
    phase = b ? 'Climb' : 'Takeoff'
    z = entry + 8 * s + 1.6 * Math.min(18, s) ** 2 + 57.6 * b + 0.55 * b * b
    pitch = 11 * clamp((s - 15.5) / 3.5)
    y = b < 4 ? 1.25 * b * b : 20 + (b - 4) * 10
    gear = clamp(1 - (b - 2) / 5)
  }
  return { x: side * x, y, z, pitch, angle: side * angle, gear, braking, phase }
}
// Signed clearance at each edge sample. Intersect the mapped taxi strips
// with the AI path once, avoiding per-frame searches or an extra texture.
export function taxiClearance(lines = []) {
  const near = []
  for (const line of lines) {
    for (let j=2; j<line.length; j+=2) {
      const x=line[j-2], z=line[j-1], u=line[j], v=line[j+1]
      if (Math.min(x,u)>85 || Math.max(x,u)<-85 ||
          Math.max(z,v)<entry-50 || Math.min(z,v)>exit+50) continue
      const dx=u-x, dz=v-z
      const len=dx*dx+dz*dz
      if (len>.01) near.push({x,z,dx,dz,len})
    }
  }
  return (px,pz,tx,tz) => {
    let clearance = 19*19
    for (const {x,z,dx,dz,len} of near) {
      const cross=dx*tz-dz*tx
      if (cross*cross < .033*len) continue
      const vx=px-x, vz=pz-z
      const q=clamp((vx*dx+vz*dz)/len)
      const r=(vx-q*dx)**2+(vz-q*dz)**2
      clearance=Math.min(clearance,r)
    }
    return Math.sqrt(clearance)
  }
}
export function traffic(c, scene, silhouette, side) {
  const taxiRoute=c.geo?.twin44?taxi44(c.geo):null
  const clearance = taxiClearance(c.geo?.osm?.taxi)
  const road = [],
    marks = []
  for (let i = 0; i <= 100; i++) {
    const p = track(24 + ((lineup - 24) * i) / 100, side)
    road.push(new T.Vector3(p.x, 0.135, -p.z))
  }
  const apronPath = new T.CatmullRomCurve3(road)
  for (const [width, height, color] of c.geo?.twin44?[]:[
    [8, 0.14, 0x596069],
    [0.14, 0.278, 0xeab957],
  ]) {
    const verts = [],
      gaps = [],
      uv = []
    let previous,
      distance = 0
    for (let i = 0; i <= 240; i++) {
      const p = apronPath.getPoint(i / 240),
        v = apronPath.getTangent(i / 240)
      if (previous) distance += previous.distanceTo(p)
      previous = p
      // Flare the pavement at both intersections. The lead-on line is
      // visible over the runway surface, beneath the white runway paint.
      const junction = 1 - clamp((Math.abs(p.x) - 24) / 17)
      const half = width > 1 ? width + 3.7 * junction * junction : width
      for (const sign of [-1, 1]) {
        verts.push(p.x + sign * v.z * half, height, p.z - sign * v.x * half)
        if (width>1)
          gaps.push(clearance(p.x + sign*v.z*7, -p.z + sign*v.x*7, v.x, -v.z))
        uv.push(sign * width, distance)
      }
      if (i)
        marks.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
    }
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    geom.setIndex(marks.splice(0))
    geom.computeVertexNormals()
    const asphalt = new T.MeshLambertMaterial({ color, side: T.DoubleSide })
    if (width > 1) {
      // Distances along and across the curve in metres. Both the tire
      // marks and edge paint follow the same arc as the taxiing aircraft.
      geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geom.setAttribute('edgeClearance', new T.Float32BufferAttribute(gaps, 1))
      asphalt.onBeforeCompile = (shader) => {
        shader.vertexShader =
          'attribute float edgeClearance; varying float openLane; varying vec2 pathMetres;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\npathMetres=uv;openLane=edgeClearance;',
          )
        shader.fragmentShader =
          'varying float openLane; varying vec2 pathMetres;\n' +
          shader.fragmentShader.replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          float lane=abs(pathMetres.x);
          float along=pathMetres.y;
          float pixel=max(.012,fwidth(pathMetres.x));
          float curve=lane+.14*sin(along*.08);
          float rubber=1.-smoothstep(.21,1.42,abs(curve-3.23));
          float border=smoothstep(12.8,14.,openLane);
          float shoulder=smoothstep(7.21,7.7,lane)*border;
          vec2 chips=floor(pathMetres*vec2(9.,6.));
          float grain=fract(52.982*fract(dot(chips,vec2(.06711,.005837))));
          float course=fract(52.982*fract(dot(floor(pathMetres/vec2(3.9,15.3)),vec2(.06711,.005837))));
          float fade=1.-smoothstep(.072,.33,pixel);
          diffuseColor.rgb*=.86+.16*course-.25*rubber-.37*shoulder+.52*(grain-.5)*fade;
          float hold=min(abs(along-65.),abs(along-${(distance - 65).toFixed(3)}));
          float markings=1.-smoothstep(.055,.13+pixel*.5,abs(mod(hold+.3,.6)-.3));
          float dash=step(.48,fract(pathMetres.x*.62));
          markings*=1.-smoothstep(.96,1.1,hold);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.58,.06),markings*mix(dash,1.,step(.3,hold))*.65);
          float lineDist=abs(abs(lane-7.08)-.18);
          float edge=(1.-smoothstep(.052,.105+pixel*.55,lineDist))*.17/(.17+pixel*.38);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.464,.065),edge*.92*border);
          `,
          )
      }
    }
    const mesh = new T.Mesh(geom, asphalt)
    scene.add(mesh)
  }
  const aircraft = [1, 0].map((type, i) => {
    const jet = airliner({
      ...fleet[type],
      color: i ? 0xe94159 : 0x17b6ca,
      tail: i ? 0x741a37 : 0x123451,
    })
    const size = i ? 0.85 : 0.74
    jet.scale.setScalar(size)
    const shadow = new T.Mesh(
      new T.PlaneGeometry(45 * size, 45 * size),
      new T.MeshBasicMaterial({
        map: silhouette,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      }),
    )
    shadow.rotation.order = 'YXZ'
    shadow.rotation.x = -pi / 2
    scene.add(jet, shadow)
    return (t, now) => {
      jet.visible = shadow.visible = t != null
      if (t == null) return
      const p = taxiRoute&&t>=24&&t<lineup ? taxiRoute(t) : track(t,side)
      jet.position.set(
        p.x,
        p.y + 0.3 + 3 * Math.sin((p.pitch * pi) / 180),
        -p.z,
      )
      jet.rotation.set((p.pitch * pi) / 180, -p.angle, 0, 'YXZ')
      jet.userData.update({
        t: now,
        gear: p.gear,
        fan: now * 33,
        ground: p.braking,
        touch: now - t,
        flaps: p.braking || t < 0 ? 1 : 0.5,
      })
      shadow.position.set(p.x + 0.45 * p.y, 0.35, -p.z + 0.7 * p.y)
      shadow.rotation.y = -p.angle
      shadow.material.opacity = 0.58 * clamp(1 - p.y / 135)
      return p
    }
  })
  const service=standOps(scene,c)
  return (f, mode, camera, aspect) => {
    service?.(f,mode)
    const t = mode ? f.t : c.sector === 2 ? Math.max(0, (6250 + f.z) / 75) : f.t
    if (mode >= 4 && mode <= 6) {
      const span = mode === 4 ? 24 : mode === 5 ? 31 : 29
      const time =
        mode === 4
          ? 24 + turn + 22 + (t % span)
          : mode === 5
            ? lineup + 11 + (t % span)
            : -6 + (t % span)
      const p = aircraft[mode === 6 ? 1 : 0](time, t)
      aircraft[mode === 6 ? 0 : 1](null, t)
      const d = Math.max(43, 70 / aspect)
      camera.near = 1
      camera.fov = 30
      camera.position.set(
        p.x - side * d,
        7 + 0.78 * p.y,
        -p.z + Math.sin(t * 0.15 - 0.79) * 18,
      )
      camera.lookAt(p.x, p.y + 4.5, -p.z)
      return
    }
    // A preceding departure clears the runway before the player's arrival.
    // Trailing arrivals keep clear until the player is airborne.
    const departure = c.takeoff
    const after = t - (f.offTime ?? Infinity)
    const time = departure
      ? after > 1 && after < 50
        ? after - 11
        : null
      : lineup + t + 5
    aircraft[0](time != null && time < lineup + 52 ? time : null, t)
    aircraft[1](c.geo?.twin44&&!taxiRoute?null:24 + turn + Math.min(106, t + 20), t)
  }
}
