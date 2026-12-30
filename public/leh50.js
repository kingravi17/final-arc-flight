// An illustrative, unranked game route in runway coordinates (metres).
// These positions and cues are not a published procedure or navigation data.
const deg = Math.PI / 180
const inbound = 33 * deg
export const turn50 = -4700
function bend(angle,radius,turn){
  const sin=Math.sin(angle), cos=Math.cos(angle)
  return Object.freeze({sin,cos,turn,radius,final:turn+radius*sin,lip:radius*(cos-1)})
}
export const guided50=bend(inbound,1500,turn50)
const {turn,final}=guided50
// Two reference points in the IVAO simulator guide, projected onto the
// published 07 axis. Round the intersection into a playable constant-radius
// turn. This is a practice exercise, not an airline track or instruction.
const west54=[-3207.263,-5794.538],east54=[130.530,-3541.174]
const leg54=Math.atan2(east54[0]-west54[0],east54[1]-west54[1])
const r54=1610
export const survey54=bend(leg54,r54,west54[1]+(r54*(Math.cos(leg54)-1)-west54[0])/Math.tan(leg54))
const course50=c=>c.leh50==='survey'?survey54:guided50
const slope = Math.tan(3 * deg)
const limit = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
const signed = x => x - 360 * Math.floor((x + 180) / 360)

export const house50 = Object.freeze({ x: -315, z: -4560 })

export function arrival50(c) {
  return c.a?.id === 'IXL' && c.practice && !c.takeoff && !c.route && !c.city45 &&
    !c.sortie && !c.mission && !c.gates && !c.flareDrill && !c.guided &&
    !c.carrier && !c.hudson && (c.leh50 === 'guided' || c.leh50 === 'visual' || c.leh50 === 'survey')
}

// Both tangents and the arc share the same position and derivative at the
// joins. Height follows distance *around* the bend, with the original 300 m
// aim point. No wall, force, collision or scoring rule is attached to a hoop.
export function path50(z,curve=guided50) {
  const {final,radius,sin,cos,lip,turn}=curve
  const angle = Math.asin(limit((final - z) / radius, 0, sin))
  const extra = Math.min(0, z - turn)
  const x = z < turn ? lip + extra * sin / cos : radius * (Math.cos(angle) - 1)
  const remaining = Math.max(0, -Math.max(final, z) + radius * angle - extra / cos)
  return { x, z, remaining, h: (remaining + 300) * slope, angle }
}

export const entry50 = Object.freeze(path50(-7310))
export const surveyEntry54=Object.freeze(path50(west54[1],survey54))
export const valleyStart54=c=>c.leh50==='survey'?surveyEntry54:entry50

// Wind relative to the first leg, for the realistic trim and entry velocity.
export function axis50(c) {
  const {sin,cos}=course50(c)
  return { head:c.head*cos-c.cross*sin, cross:c.cross*cos+c.head*sin }
}

export function enter50(f, c, density) {
  const { x, z, h } = valleyStart54(c)
  const {sin,cos}=course50(c)
  const kt = .514444
  const tas = f.v * kt * Math.sqrt(1.225 / density)
  // Resolve the air-relative velocity in the direction of the first leg.
  // The selected wind is still fixed in the original airport coordinates.
  const axis = axis50(c)
  const head = kt * axis.head
  const across = kt * axis.cross
  const k = 1 + slope * slope
  const speed = (Math.sqrt(k * (tas * tas - across * across) - head * head * slope * slope) - head) / k
  const vx = speed * sin, vz = speed * cos
  const heading = Math.atan2(vx - c.cross * kt, vz + c.head * kt) / deg
  Object.assign(f, {
    x, z, h, heading, vx, vz, vs: -speed * slope, groundSpeed: speed / kt,
    clearance: h - (c.geo?.altitude?.(x, z) ?? 0),
    // Let a centred stick roll level on this non-runway heading.
    retainCourse: 1, rolloutCourse: heading, yaw: heading,
  })
  return f
}

// A short lead compensates for roll response. Follow the actual ground track
// across the bend so that the command does not follow the crab angle.
export function advice50(c, f) {
  if (!arrival50(c) || f.ground || f.done || f.impact) return null
  const curve=course50(c), {turn,final,cos,radius}=curve
  if(f.z>= (curve===survey54?-2290:-2900))return null
  const here = path50(f.z,curve)
  const track = Math.atan2(f.vx, f.vz) / deg
  if (Math.abs(f.x - here.x) > 900 || Math.abs(signed(track - here.angle / deg)) > 85) return null
  const lead = limit(f.vz * 6, 320, 635)
  const aim = path50(f.z + lead,curve)
  const turnError = signed(Math.atan2(aim.x - f.x, lead) / deg - track)
  const untilTurn = (turn - f.z) / cos
  const before = untilTurn > Math.max(64, f.groundSpeed * .53)
  const onArc = !before && f.z < final
  // Announce the landmark while it is still inside a phone's narrow
  // forward view. The actual bank cue waits for the start of the arc.
  const turnSoon = before && untilTurn < 1200
  const heading = String((Math.round(c.a.hdg + (f.heading || 0)) + 360) % 360).padStart(3,'0')
  const course = heading + '° · ' + (before
    ? 'TURN IN ' + (Math.ceil(untilTurn / 50) * .05).toFixed(2)
    : (here.remaining / 1000).toFixed(2)) + ' km'
  const phase = before ? 'VALLEY ENTRY' : onArc ? 'LEFT TURN' : 'JOIN FINAL'
  if (c.leh50 !== 'guided') return {course,phase}
  const dx = f.x - here.x
  let prompt
  if (f.h < here.h - 37) prompt = 'LOW · EASE UP'
  else if (f.h > here.h + 58) prompt = 'HIGH · LOWER NOSE'
  else if (before && Math.abs(dx) < 55 && Math.abs(track - 33) < 2.7)
    prompt = turnSoon ? 'RED ROOF · LEFT AHEAD' :
      f.gear < .01 && !c.manual && f.t < 6 ? 'LOWER GEAR' : 'FOLLOW THE RINGS'
  else if (onArc && Math.abs(dx) < 50 && Math.abs(track - here.angle / deg) < 4) {
    const bank = Math.atan((f.groundSpeed * .514444) ** 2 / (radius * 9.80665)) / deg
    prompt = final - f.z < lead * .22 ? 'ROLL LEVEL' : '← BANK ' + Math.round(bank) + '°'
  } else if (Math.abs(turnError) > 2.1) {
    prompt = turnError < 0 ? '← CORRECT LEFT' : 'CORRECT RIGHT →'
  } else if (Math.abs(f.roll) > 3) prompt = 'ROLL LEVEL'
  else if (f.gear < .01 && !onArc) prompt = 'LOWER GEAR'
  else prompt = onArc ? 'FOLLOW THE ARC' : 'LINE UP · ' + c.a.rwy
  return {course,phase,prompt}
}

const marks50 = [-6630,-6020,-5480,-5010,-4700,-4430,-4160,final,-3420,-2920,-2310,-1590,-870]
  .map(z=>path50(z))

// Unlit, depth-tested guide overlays with a one-pixel dark stroke. The
// screen-facing chevrons mark the bend and the roof pointer has no hitbox.
export function valleyGates50(T, scene, c) {
  if (!arrival50(c) || c.leh50 !== 'guided') return
  const shape = new T.PlaneGeometry(2, 2)
  function marker(p, radius, steer, roof = false) {
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide,
      uniforms: { weight50: {value: 0}, style50: {value: roof ? 2 : steer ? 1 : 0} },
      vertexShader: `varying vec2 point50;
        void main(){
          point50=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `varying vec2 point50;
        uniform float weight50, style50;
        void main(){
          vec2 p=point50;
          float r=length(p);
          float aa=clamp(fwidth(r),.003,.085);
          float rim=abs(r-.820);
          vec3 ink=vec3(.21,.98,.82);
          if(style50>.5){
            ink=vec3(1.,.69,.17);
            // Left-pointing chevron on the inside of the turn.
            float arrow=max(abs(abs(p.y)-.94*(p.x+.84)),abs(p.y)-.24);
            rim=min(rim,arrow*.63);
          }
          if(style50>1.5){
            ink=vec3(1.,.305,.17);
            rim=abs(abs(p.x)+abs(p.y)-.67)*.61;
          }
          float stroke=style50>1.5?.075:.016;
          float outline=1.-smoothstep(stroke+.64*aa,stroke+2.12*aa,rim);
          if(outline<.005)discard;
          float core=1.-smoothstep(stroke-.44*aa,stroke+.68*aa,rim);
          gl_FragColor=vec4(mix(vec3(.013,.047,.052),ink,core),outline*weight50);
          #include <colorspace_fragment>
        }`
    })
    const mesh = new T.Mesh(shape, mat)
    mesh.name = roof ? 'Leh roof pointer' : 'Leh valley guide'
    mesh.position.set(p.x, p.h + 3.5, -p.z)
    mesh.rotation.y = -p.angle
    mesh.scale.setScalar(radius)
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const rings = marks50.map(g => marker(g, g.z > -3000 ? 42 : 66,
    g.z >= -5010 && g.z < final))
  const floor = c.geo?.altitude?.(house50.x, house50.z) ?? 40
  const tip = marker({...house50, h:floor+29, angle:inbound}, 14, false, true)
  return (f,hero) => {
    const active = !hero && !f.ground && !f.done && !f.impact
    for(let i=0;i<rings.length;i++){
      const ring=rings[i], p=marks50[i]
      const d=(p.z-f.z)*Math.cos(p.angle)+(p.x-f.x)*Math.sin(p.angle)
      const alpha=limit((d-90)/215)*limit((1630-d)/1120)
      ring.visible=active && alpha>.005
      if(ring.visible)ring.material.uniforms.weight50.value=.88*alpha
    }
    const d=Math.hypot(house50.x-f.x,house50.z-f.z)
    tip.visible=active && f.z < turn && d<2600
    if(tip.visible){
      const size=limit(.013*d,9,32)
      tip.position.y=floor+21+size*.67
      tip.scale.setScalar(size)
      tip.material.uniforms.weight50.value=limit((2600-d)/500)*limit((d-260)/160)
    }
  }
}

