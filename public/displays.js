import {hudsonBoats42} from './hudsonBoats42.js'
import { clamp } from './flight.js'
import { airframe, speeds } from './fleet.js'
import { departureSpeed } from './enroute.js'
const white = '#f0f6ff',
  teal = '#58f9ca',
  mag = '#fc71fc',
  cyan = '#5edcff',
  amber = '#ffbe55',
  black = '#05101b',
  yellow = '#ffe658'
const rad = Math.PI / 180,
  R = Math.round
const bearing = (v) => String((R(v) + 360) % 360).padStart(3, '0')
// The flight display, glareshield and enlarged panel share one speed bug.
// A takeoff performance card retains VR after liftoff, even during climb.
export function speedTarget(f, c) {
  if (f.ground || c.gates || c.sortie?.gearUp || c.sortie?.powerOut) return null
  if (c.abort) return f.abortNow ? null : { label: 'RTO', knots: 90 }
  const profile = speeds(c, f)
  if (f.rolling) return { label: 'VR', knots: profile.vr }
  if (c.route && c.sector === 1)
    return { label: f.ap ? 'AP' : 'TGT', knots: f.speedBug ?? (f.selected ?? 25) + 240 }
  if (c.takeoff) return { label: 'CLB', knots: departureSpeed(profile) }
  if (c.sortie?.id === 'flaps' && Number.isFinite(f.speedBug))
    return { label: 'VAPP', knots: f.speedBug }
  if (f.speedBug != null && !f.perf && f.speedBug !== profile.ref)
    return { label: f.ap ? 'AP' : 'TGT', knots: f.speedBug }
  return { label: 'VREF', knots: profile.ref }
}

export const fanSpeed = f => 22 + f.power * 0.755 + (f.reverse || 0) * 43
export function systemFault(f, c) {
  if (c.sortie?.powerOut) return 'BOTH ENG OUT'
  if (f.thrustScale32 === 0.5) return f.rightOut32 ? 'R ENG OUT' : 'L ENG OUT'
  if (f.gearJam32) return 'GEAR JAM'
  if (f.flapJam33) return 'FLAP JAM'
  if (f.grip32 < 1) return 'SKID'
  return ''
}

// Keep lever selections distinct from the gradual movement of the surfaces.
export function spoilerState(f, c) {
  if (c.sortie?.id === 'reserve' && f.ground)
    return R((f.spoiler ?? 0) * 100) + '%'
  if ((c.real || c.sortie?.id === 'reserve') && !f.armed) return 'OFF'
  return f.ground ? 'DEPLOYED' : 'ARMED'
}
function reverseState(f, c) {
  if (c.sortie?.id === 'reserve') {
    if (f.revOn) return 'REV'
    return f.reverse > 0.01 ? 'STOW' : 'N1'
  }
  return f.reverse > 0.15 ? 'REV' : 'N1'
}
export function reserveStatus(f) {
  if (!f.ground) return f.armed ? 'SPLR ARM' : 'SPLR OFF'
  if (f.cutout33) return 'REV CUTOUT'
  if (f.revOn) return 'REV ON'
  if (f.reverse > 0.01) return 'REV STOW'
  return 'REV OFF'
}
// vz is exactly zero in a beam-on pass. Preserve that vector and use
// the aircraft heading only when the aircraft has no ground track.
export function trackAngle(f) {
  const vx = f.vx ?? 0, vz = f.vz ?? 0
  return vx || vz ? Math.atan2(vx, vz) : (f.heading || 0) * rad
}
// The range selector uses a shared detent for the panel and enlarged map.
// A route swaps to the local runway scale for the last 6.25 km.
export const ranges = [0, 10, 5, 2]
export function displayRange(f, c, selection = 0) {
  return (
    selection ||
    (c.route
      ? c.sector === 2
        ? 2
        : f.d < 65000
          ? 2
          : 10
      : f.z > -1650
        ? 2
        : 5)
  )
}
export function rangeLabel(c, n) {
  return c.route
    ? n === 10
      ? 'Trip'
      : n === 5
        ? '280 km'
        : c.sector === 2
          ? '2 km'
          : '50 km'
    : n + ' km'
}
export function guidance(f, c) {
  if(c.hudson){
    const offset=Math.round(Math.abs(f.x))
    return {action:offset<3?'Midriver':offset+' m '+(f.x<0?'left':'right')+' of centre',
      next:f.ground?'Afloat':f.z>c.target?'Rescue zone · '+Math.round(f.z-c.target)+' m past aim':
        'Hudson · '+((c.target-f.z)/1000).toFixed(1)+' km to aim'}
  }
  const x = f.x || 0,
    z = f.z || 0,
    err = f.err ?? -x
  const gate = c.gates?.[f.passed || 0]
  const correction = gate ? gate.x - x : err
  // NAV describes position relative to the target. Only the flight
  // director gives stick commands, which also account for lateral velocity.
  const drift =
    Math.abs(correction) < 2
      ? 'On track'
      : Math.round(Math.abs(correction)) +
        ' m ' +
        (correction > 0 ? 'left' : 'right') +
        (gate ? ' of gate' : c.route && c.sector !== 2 ? ' of track' : ' of CL')
  if (gate)
    return {
      action: drift,
      next:
        'Gate ' +
        ((f.passed || 0) + 1) +
        ' · ' +
        Math.max(0, Math.round(gate.z - z)) +
        ' m',
    }
  if (f.ground)
    return {
      action: f.brakeCue ? 'Hold brake' : 'Rollout',
      next:
        Math.round(Math.abs(c.target - z)) +
        (c.target < z ? ' m past line' : ' m to line'),
    }
  const r = c.route
  if (r && c.sector !== 2) {
    const dist = Math.max(0, (f.d ?? r.length) / 1000)
    const ete = Math.round((60 * dist) / Math.max(1, f.groundSpeed * 1.852))
    return {
      action: drift,
      next:
        r.to.id +
        ' ' +
        dist.toFixed(1) +
        ' km' +
        (f.groundSpeed > 120
          ? ' · ' +
            (ete >= 60 ? Math.floor(ete / 60) + 'h ' : '') +
            (ete % 60) +
            'm'
          : ''),
    }
  }
  return {
    action: drift,
    next:
      'RWY ' +
      c.a.rwy +
      ' · ' +
      (c.takeoff
        ? Math.max(0, Math.round(c.a.len - z)) + ' m left'
        : Math.round(Math.max(0, -z)) + ' m'),
  }
}
export function glass(
  g,
  f,
  c,
  mode,
  range,
  compact = false,
  mobile = false,
  smallTray = false,
  useTapes = false,
  splitHud = false,
) {
  const w = 400
  g.setTransform(g.canvas.width / w, 0, 0, g.canvas.height / w, 0, 0)
  const fill = (x, y, b, h, col) => {
    g.fillStyle = col
    g.fillRect(x, y, b, h)
  }
  function txt(s, x, y, n = 17, color = white, align = 'center', limit) {
    if (smallTray && mode === 0) {
      // On a narrow moving tape, reserve the widest part of the label
      // for the changing digits. The steady readout keeps its own box.
      return readout(s, x, y, Math.max(n, 32), color, align, limit)
    }
    if (smallTray) n = Math.max(n, mode === 1 ? 28 : 30)
    g.fillStyle = color
    g.font = 'bold ' + n + 'px Consolas, monospace'
    g.textAlign = align
    if (smallTray && limit) g.fillText(s, x, y, limit)
    else g.fillText(s, x, y)
  }
  // Text on the 3D screens and the compact drawer is designed for one
  // glance. Use the same typeface as the HUD and leave room for five
  // altitude digits, a signed vertical speed, or a long runway name.
  const brief = mobile || smallTray
  function readout(value, x, y, size, color, align = 'center', width = 380) {
    g.fillStyle = color
    g.font =
      '700 ' +
      size +
      (mobile ? 'px Condensed, sans-serif' : 'px Barlow, sans-serif')
    g.textAlign = align
    g.fillText(value, x, y, width)
  }
  function line(color, b, ...p) {
    g.beginPath()
    for (const [x, y] of p) g.lineTo(x, y)
    g.lineWidth = b
    g.strokeStyle = color
    g.stroke()
  }
  function arc(x, y, r, a, b, color, size = 2) {
    g.beginPath()
    g.arc(x, y, r, a * rad, b * rad)
    g.strokeStyle = color
    g.lineWidth = size
    g.stroke()
  }
  function clip(x, y, b, h) {
    g.save()
    g.beginPath()
    g.rect(x, y, b, h)
    g.clip()
  }
  function diamond(x, y) {
    line(mag, 4, [x, y - 8], [x + 7, y], [x, y + 8], [x - 7, y], [x, y - 8])
  }
  fill(0, 0, w, w, black)
  const alt = f.h * 3.28084,
    vs = f.vs * 196.85,
    hdg = (f.course ?? c.a.hdg) + f.heading
  if (mode === 0) {
    const pitch = f.attitude ?? (f.pitch ?? 0) + 2.4
    const target = speedTarget(f, c)
    const lowSpeed = !f.ground && !f.rolling && (f.stall || f.nearStall)
    const loc = clamp((f.err ?? -f.x) / 100, -1, 1),
      gs = clamp((f.h - (300 - f.z) * 0.0524) / 23, -1, 1)
    // A full-width attitude window for a 55–240 px screen. The drawer
    // keeps the conventional scrolling tapes available with a single tap.
    if (brief && !useTapes) {
      // Tiny physical screens sit below the live speed and altitude HUD.
      // Give their full upper half to the attitude and bank indicators.
      // In a split landscape cockpit, speed and vertical rate are already
      // visible alongside the drawer. Use that row for a larger horizon.
      const mid = mobile ? 162 : splitHud ? 151 : 190
      const top = mobile || splitHud ? 0 : 74
      if (top) {
        fill(0, 0, 400, top, '#0c2130')
        fill(198, 12, 3, top - 24, '#476475')
        readout(R(f.v), 10, 57, 62, lowSpeed ? amber : teal, 'left', 112)
        readout('KT', 177, 53, 34, white, 'right')
        readout('MSL', 216, 51, 33, white, 'left')
        readout(R(alt + (f.base ?? c.a.elev)), 390, 57, 60, teal, 'right', 118)
      }
      clip(0, top, 400, 302 - top)
      g.translate(200, mid)
      g.rotate(-f.roll * rad)
      g.translate(0, pitch * 6)
      const sky = g.createLinearGradient(0, -145, 0, 0)
      sky.addColorStop(0, '#10458e')
      sky.addColorStop(1, '#409dee')
      const soil = g.createLinearGradient(0, 0, 0, 165)
      soil.addColorStop(0, '#a36235')
      soil.addColorStop(1, '#543323')
      fill(-410, -650, 820, 650, sky)
      fill(-410, 0, 820, 650, soil)
      for (let i = -10; i <= 10; i++) {
        if (i && ((mobile && i % 2) || Math.abs(i * 30 + pitch * 6) > 78))
          continue
        const a = i === 0 ? 350 : i % 2 ? 23 : 46
        line(white, mobile ? 8 : i ? 4 : 6, [-a, i * 30], [a, i * 30])
      }
      if (c.takeoff && !c.abort && (f.rolling || alt < 300) && f.v > 75)
        for (const s of [-1, 1]) line(mag, 9, [s * 55, -72], [s * 98, -72])
      g.restore()
      {
        g.save()
        g.translate(200, mid + (mobile ? -16 : splitHud ? 0 : 24))
        for (const angle of [-45, -30, -15, 0, 15, 30, 45]) {
          const a = angle * rad,
            x = Math.sin(a),
            y = -Math.cos(a)
          line(
            white,
            mobile ? 8 : 4,
            [x * 129, y * 129],
            [x * (angle % 30 ? 117 : 110), y * (angle % 30 ? 117 : 110)],
          )
        }
        g.rotate(f.roll * rad)
        line(yellow, mobile ? 10 : 6, [-12, -86], [0, -108], [12, -86])
        g.restore()
      }
      for (const s of [-1, 1]) {
        const bar = [
          [200 + s * 172, mid],
          [200 + s * 60, mid],
          [200 + s * 60, mid + 26],
        ]
        line(black, 21, ...bar)
        line(yellow, mobile ? 13 : 10, ...bar)
      }
      if (!f.ground && !c.takeoff && c.sector !== 1) {
        line(
          mag,
          mobile ? 11 : 8,
          [200 + loc * 87, mid - 52],
          [200 + loc * 87, mid + 52],
        )
        line(mag, mobile ? 11 : 8, [130, mid + gs * 77], [270, mid + gs * 77])
      }
      fill(193, mid - 7, 14, 14, yellow)
      fill(0, 302, 400, 98, '#0c2130')
      if (mobile) {
        readout(
          (pitch > 0 ? '+' : '') + pitch.toFixed(1) + '°',
          200,
          384,
          98,
          white,
        )
      } else {
        readout('HDG', 14, 337, 33, cyan, 'left')
        readout(splitHud ? 'MSL FT' : 'FT/MIN', 386, 337, 33, cyan, 'right')
        readout(bearing(hdg) + '°', 14, 388, 54, white, 'left')
        readout(
          splitHud ? R(alt + (f.base ?? c.a.elev)) : (vs > 0 ? '+' : '') + R(vs),
          386,
          388,
          54,
          splitHud ? teal : f.stall ? amber : white,
          'right',
          200,
        )
      }
      return
    }
    const speedMode = f.ground ? 'ROLLOUT'
      : f.stall ? 'STALL'
      : c.abort ? 'RTO'
      : c.route && !f.rolling ? (f.ap ? 'A/THR' : 'THR')
      : target?.label ?? 'SPEED'
    txt(
      speedMode,
      speedMode.length <= 4 ? 36 : 58,
      smallTray ? 28 : 24,
      19,
      lowSpeed ? amber : teal,
      'center',
      110,
    )
    txt(
      c.hudson ? 'GLIDE' : c.route ? (f.ap ? 'AP NAV' : 'HAND') : c.manual ? 'MANUAL' : 'ASSIST',
      184,
      smallTray ? 28 : 24,
      19,
      teal,
      'center',
      115,
    )
    txt(
      c.route
        ? f.phase
        : c.takeoff
          ? 'DEP'
          : f.shear
            ? 'SHEAR'
            : alt < 30
              ? 'FLARE'
              : 'APP',
      313,
      smallTray ? 28 : 24,
      19,
      f.shear ? amber : teal,
      'center',
      144,
    )
    if (!smallTray) line('#455669', 2, [0, 33], [400, 33])
    clip(78, 47, 210, 253)
    g.translate(183, 171)
    // The horizon moves opposite the aircraft; the bank pointer below
    // indicates the actual direction of bank against its fixed scale.
    g.rotate(-f.roll * rad)
    g.translate(0, pitch * 4.1)
    const sky = g.createLinearGradient(0, -175, 0, 0)
    sky.addColorStop(0, '#0c4085')
    sky.addColorStop(1, '#419bf0')
    const soil = g.createLinearGradient(0, 0, 0, 160)
    soil.addColorStop(0, '#ad6534')
    soil.addColorStop(1, '#593829')
    fill(-360, -360, 720, 360, sky)
    fill(-360, 0, 720, 360, soil)
    for (let i = -10; i <= 10; i++) {
      const y = i * 20.5,
        a = i === 0 ? 214 : i % 2 ? 15 : 37
      line(white, 2, [-a, y], [a, y])
      // Separate the pitch labels from the bank arc and digital attitude.
      const dy = y + pitch * 4.1
      if (i && i % 2 === 0 && dy > -85 && dy < 40 && (!smallTray || Math.abs(i) === 2))
        for (const s of [-1, 1])
          txt(Math.abs(i * 5), s * 53, y + 6, compact ? 20 : 16)
    }
    if (c.takeoff && !c.abort && (f.rolling || alt < 300) && f.v > 75) {
      // Target attitude on the pitch ladder, tied to the true aircraft horizon.
      line(mag, 4, [-63, -49.2], [-34, -49.2])
      line(mag, 4, [34, -49.2], [63, -49.2])
    }
    g.restore()
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const x = Math.sin(a * rad),
        y = -Math.cos(a * rad)
      line(
        white,
        3,
        [183 + 92 * x, 153 + 92 * y],
        [183 + (a % 30 ? 100 : 105) * x, 153 + (a % 30 ? 100 : 105) * y],
      )
    }
    g.save()
    g.translate(183, 153)
    g.rotate(f.roll * rad)
    line(yellow, 3, [-6, -80], [0, -90], [6, -80], [-6, -80])
    g.restore()
    for (const s of [-1, 1]) {
      const p = [
        [183 + s * 94, 171],
        [183 + s * 36, 171],
        [183 + s * 36, 185],
      ]
      line(black, 10, ...p)
      line(yellow, 4, ...p)
    }
    fill(179, 167, 8, 8, yellow)
    if (!f.ground && !c.takeoff && c.sector !== 1) {
      // Flight director bars follow the localizer and glide slope.
      line(mag, 3, [183 + loc * 58, 137], [183 + loc * 58, 205])
      line(mag, 3, [144, 171 + gs * 55], [222, 171 + gs * 55])
    }
    fill(smallTray ? 126 : 140, 224, smallTray ? 114 : 87, 30, '#031724db')
    txt(
      (pitch > 0 ? '+' : '') + pitch.toFixed(1) + '°',
      183,
      smallTray ? 249 : 247,
      smallTray ? 33 : 23,
      white,
    )
    for (let i = -2; i <= 2; i++) {
      arc(278, 171 + i * 37, 3, 0, 360, white)
      arc(183 + i * 39, 311, 3, 0, 360, white)
    }
    if (!f.ground && !c.takeoff && c.sector !== 1) {
      diamond(183 + loc * 78, 311)
      diamond(278, 171 + gs * 74)
    }
    for (const speed of [true, false]) {
      const n = speed ? f.v : alt + (f.base ?? c.a.elev),
        x = speed ? 0 : 298,
        b = speed ? 68 : 75,
        step = speed ? 10 : 100
      clip(x, 58, b, 225)
      fill(x, 58, b, 225, '#283748')
      for (let j = -5; j <= 5; j++) {
        const q = Math.floor(n / step) + j,
          y = 171 + (n / step - q) * 40
        if (q < 0) continue
        fill(speed ? x + 54 : x, y, 14, 2, white)
        fill(speed ? x + 60 : x, y + 20, 8, 2, white)
        const margin = smallTray ? 18 : 10
        if (y < 58 + margin || y > 283 - margin || Math.abs(y - 171) < 20 + margin) continue
        txt(
          q * step,
          speed ? x + 28 : x + 42,
          y + (smallTray ? 11 : 7),
          speed ? 20 : 16,
          white,
          'center',
          speed ? 50 : 62,
        )
      }
      if (speed && !f.ground && !f.rolling) {
        // Before the first physics tick the realistic card gives 1g VREF = 1.27 VS.
        const stall = f.stallSpeed ?? (f.perf?.ref ? f.perf.ref / 1.27 : airframe(c).stall)
        const top = clamp(171 + (n - stall) * 4, 58, 283)
        fill(60, top, 7, 283 - top, '#ff4e35')
      }
      g.restore()
      const boxLeft = smallTray && !speed ? 286 : x
      const boxWidth = smallTray ? (speed ? 76 : 90) : b
      fill(boxLeft, 151, boxWidth, 40, white)
      fill(boxLeft + 2, 153, boxWidth - 4, 36, black)
      txt(
        R(n),
        boxLeft + boxWidth / 2,
        smallTray ? 185 : 180,
        smallTray ? 42 : speed ? 31 : n > 9999 ? 22 : 26,
        speed && lowSpeed ? amber : teal,
        'center',
        boxWidth - 6,
      )
    }
    if (target) {
      txt(R(target.knots), 36, smallTray ? 55 : 52, 20, mag)
      const y = 171 + (f.v - target.knots) * 4
      if (y >= 65 && y <= 276) {
        const tip = smallTray && Math.abs(y - 171) < 25 ? 75 : 68
        line(mag, 4, [tip + 8, y - 7], [tip, y], [tip + 8, y + 7])
      }
    }
    txt('MSL', 333, smallTray ? 55 : 52, 15, cyan)
    line(white, 2, [388, 65], [388, 279])
    line(teal, 5, [398, 171], [379, 171 - clamp(vs / 2000, -1, 1) * 104])
    txt(
      (vs > 0 ? '+' : '') + R(vs),
      353,
      310,
      smallTray ? 27 : 17,
      teal,
      'center',
      88,
    )
    fill(smallTray ? 113 : 125, 263, smallTray ? 140 : 116, 30, black)
    txt(
      'RA ' + R(f.clearance == null ? alt : f.clearance * 3.28084),
      183,
      smallTray ? 289 : 285,
      22,
      alt < 50 ? amber : teal,
      'center',
      134,
    )
    clip(0, 326, 400, 74)
    fill(0, 339, 400, 61, '#202f40')
    for (let i = -5; i <= 5; i++) {
      const a = Math.floor(hdg / 10) * 10 + i * 10,
        x = 200 + (a - hdg) * 5
      fill(x, 339, 2, 12, white)
      if (
        Math.abs(x - 200) > 25 &&
        (!smallTray || (a % 20 === 0 && x > 28 && x < 372))
      )
        txt(bearing(a), x, 388, 17)
    }
    fill(smallTray ? 161 : 167, 328, smallTray ? 78 : 66, 44, black)
    txt(bearing(hdg), 200, smallTray ? 364 : 359, smallTray ? 43 : 30, teal)
    g.restore()
  } else if (mode === 1) {
    if(c.hudson){
      // Both sizes use the same heading-up chart and the boats tested
      // by the flight model. The bright band marks the rescue corridor.
      const top=mobile?81:60,cy=mobile?263:290,bottom=mobile?312:341
      const px=(cy-top-12)/(range*1000),x=-f.x*px,z=f.z*px
      fill(0,top,400,bottom-top,'#192e37')
      readout('HUDSON',12,top-13,mobile?68:43,teal,'left',211)
      readout(bearing(hdg)+'°',389,top-13,mobile?63:43,white,'right',151)
      clip(0,top,400,bottom-top)
      g.translate(200,cy)
      g.save()
      g.rotate(-f.heading*rad)
      const bank=650*px
      fill(x-bank,-460,2*bank,920,'#094469')
      fill(x-300*px,z-2350*px,600*px,3900*px,'#126857')
      for(const side of [-1,1])fill(x+side*bank-1.5,-460,3,920,'#86b2bd')
      g.setLineDash([10,8])
      line(cyan,3,[x,-460],[x,460])
      g.setLineDash([])
      line(mag,6,[x-300*px,z-c.target*px],[x+300*px,z-c.target*px])
      for(const b of hudsonBoats42){
        const bx=x+b.x*px,by=z+b.z*px
        fill(bx-4,by-6,8,12,amber)
      }
      g.restore()
      g.save()
      g.rotate(trackAngle(f)-f.heading*rad)
      line(white,3,[0,-25],[0,top-cy+8])
      g.restore()
      for(const [col,size] of [[black,14],[yellow,8]]){
        line(col,size,[0,-23],[0,20])
        line(col,size,[-24,7],[0,-7],[24,7])
        line(col,size,[-10,20],[10,20])
      }
      g.restore()
      const label=f.ground?'AFLOAT':Math.abs(f.x)<3?'CENTRE':R(Math.abs(f.x))+' M '+(f.x<0?'L':'R')
      readout(label,14,389,mobile?72:41,white,'left',222)
      readout(range+' KM',385,389,mobile?63:41,cyan,'right',138)
      return
    }
    if (c.route && (c.sector !== 2 || range !== 2)) {
      const route = c.route,
        s = clamp(f.s || 0, 0, route.length),
        remaining = route.length - s
      const full = range === 10
      const depth = full ? route.length : range === 5 ? 280000 : 50000
      const scale = 244 / depth
      const origin = full ? 0 : s
      const y = (z) => 314 - (z - origin) * scale
      const x = (v) => 200 + scale * v
      const top = y(route.length),
        bottom = y(0)
      const pilotY = y(s)
      const left = mobile ? route.to.id : route.from.id + ' › ' + route.to.id
      const right =
        (remaining / 1000).toFixed(remaining < 100000 ? 1 : 0) + ' km'
      if (mobile) {
        fill(0, 0, 400, 92, '#0c2130')
        readout(left, 10, 78, 92, cyan, 'left', 146)
        readout(right.replace(' km', 'KM'), 390, 78, 92, teal, 'right', 220)
      } else if (brief) {
        fill(0, 0, 400, 50, '#0c2130')
        readout(left, 10, 40, 42, cyan, 'left', 187)
        readout(right, 390, 40, 41, teal, 'right', 186)
      } else {
        txt(left, 10, 29, compact ? 27 : 23, cyan, 'left')
        txt(right, 390, 29, compact ? 27 : 23, teal, 'right')
      }
      if (mobile) {
        // Preserve map proportions between the two larger readouts.
        clip(0, 92, 400, 206)
        g.translate(62, 60)
        g.scale(0.69, 0.69)
      } else clip(0, brief ? 50 : 40, 400, brief ? 292 : 302)
      const layer = terrainChart(route, depth, origin)
      if (layer) {
        g.drawImage(layer.cv, 0, -56 + (origin - layer.at) * scale, 400, 408)
      }
      for (let i = -3; i <= 3; i++) {
        line('#d4f7ff18', 1, [200 + 60 * i, 40], [200 + 60 * i, 342])
        line('#d4f7ff18', 1, [0, 193 + 60 * i], [400, 193 + 60 * i])
      }
      if (!full) {
        arc(200, 314, 122, 180, 360, '#b2eaff69', 1.5)
        arc(200, 314, 244, 180, 360, '#b2eaff88', 2)
        if (!brief)
          txt(depth / 2000 + ' km', 117, 204, compact ? 22 : 16, white)
      }
      line('#001624', 8, [200, Math.max(40, top)], [200, Math.min(345, bottom)])
      const trackWidth = mobile ? 16 : brief ? 8 : 4
      line(teal, trackWidth, [200, pilotY], [200, Math.min(345, bottom)])
      line(mag, trackWidth, [200, pilotY], [200, Math.max(40, top)])
      const toc = (route.cruise - route.from.elev * 0.3048 - 500) / 0.078 + 5000
      const tod =
        route.length - (route.cruise - route.to.elev * 0.3048) / 0.0524 + 300
      const middle =
        (route.length * 0.0524 +
          (route.to.elev - route.from.elev) * 0.3048 +
          300 * 0.0524 -
          500 +
          5000 * 0.078) /
        (0.0524 + 0.078)
      const stops =
        toc < tod
          ? [
              [toc, 'T/C'],
              [tod, 'T/D'],
            ]
          : [[middle, 'T/D']]
      const occupied = [pilotY]
      for (const [z, n] of [
        [0, route.from.id],
        [route.length, route.to.id + ' ' + route.to.rwy],
        ...stops,
      ]) {
        const a = y(z)
        if (a < (brief ? 66 : 52) || a > 332) continue
        if (
          n[1] === '/' &&
          occupied.some((k) => Math.abs(a - k) < (brief ? 47 : 25))
        )
          continue
        occupied.push(a)
        if (Math.abs(a - pilotY) > 18) diamond(200, a)
        if (mobile) continue
        if (brief) {
          fill(224, a - 18, 166, 38, '#05101bd4')
          readout(n, 229, a + 12, 36, white, 'left', 156)
        } else txt(n, 225, a + 6, compact ? 22 : 19, white, 'left')
      }
      for (const city of mobile ? [] : route.cities || []) {
        const cx = x(city.x),
          cy = y(city.s)
        if (
          cx < 10 ||
          cx > 390 ||
          cy < (smallTray ? 91 : 60) ||
          cy > 329 ||
          occupied.some((k) => Math.abs(k - cy) < (compact ? 53 : 30))
        )
          continue
        occupied.push(cy)
        const leftHalf = cx <= 205,
          edge = leftHalf ? 8 : 392
        fill(cx - 2, cy - 2, 4, 4, cyan)
        g.save()
        g.shadowColor = '#001220'
        g.shadowBlur = 4
        const name = city.name.split(' (')[0]
        const len = compact ? 10 : 15
        if (smallTray) {
          const label = name.length > 9 ? name.slice(0, 8).trim() + '…' : name
          readout(
            label,
            edge,
            cy - 4,
            34,
            cyan,
            leftHalf ? 'left' : 'right',
            168,
          )
        } else
          txt(
            name.length > len ? name.slice(0, len - 1).trim() + '…' : name,
            edge,
            cy - 4,
            compact ? 22 : 17,
            cyan,
            leftHalf ? 'left' : 'right',
          )
        g.restore()
        if (occupied.length > 8) break
      }
      const offset = clamp((f.x || 0) * scale, -174, 174)
      g.translate(200 + offset, pilotY)
      g.rotate((f.heading || 0) * rad)
      if (mobile) g.scale(1.48, 1.48)
      g.fillStyle = yellow
      g.beginPath()
      for (const [a, b] of [
        [0, -24],
        [4, -17],
        [4, -5],
        [23, 6],
        [23, 10],
        [4, 4],
        [3, 13],
        [10, 18],
        [10, 21],
        [0, 18],
        [-10, 21],
        [-10, 18],
        [-3, 13],
        [-4, 4],
        [-23, 10],
        [-23, 6],
        [-4, -5],
        [-4, -17],
      ])
        g.lineTo(a, b)
      g.closePath()
      g.strokeStyle = black
      g.lineWidth = 2
      g.stroke()
      g.fill()
      g.restore()
      const track = (f.course ?? c.a.hdg) + trackAngle(f) / rad
      if (mobile) {
        fill(0, 298, 400, 102, '#0c2130')
        readout('TRK ' + bearing(track) + '°', 200, 372, 86, white)
      } else if (brief) {
        readout('TRK ' + bearing(track) + '°', 12, 379, 40, white, 'left')
        readout(rangeLabel(c, range), 388, 379, 40, cyan, 'right', 166)
      } else {
        txt(
          'TRK ' + bearing(track) + '°',
          10,
          369,
          compact ? 23 : 19,
          white,
          'left',
        )
        txt(
          guidance(f, c).action,
          390,
          369,
          compact ? 22 : 19,
          cyan,
          'right',
          225,
        )
      }
      fill(11, 384, 378, 7, '#243849')
      fill(11, 384, (378 * s) / route.length, 7, teal)
      return
    }

    // Heading-up local chart. Use only two distance rings on small
    // screens. Gate labels stay horizontal as the aircraft turns.
    if (brief) {
      const north = -(f.heading || 0) * rad
      const radius = mobile ? 159 : 197
      const px = radius / (range * 1000)
      const cy = mobile ? 263 : 287
      const top = mobile ? 94 : 69
      const bottom = mobile ? 303 : 327
      const next = f.passed || 0
      const gates = c.gates || []
      fill(0, 0, 400, top, '#0c2130')
      if (mobile) {
        // The guidance panel already gives heading. Keep the runway
        // designator visible here, especially on airports with parallels.
        readout(c.a.id, 14, 77, 88, teal, 'left', 166)
        readout(c.a.rwy, 386, 77, 88, white, 'right', 193)
      } else {
        readout(bearing(hdg) + '°', 13, 54, 57, teal, 'left', 190)
        readout(c.a.id + ' ' + c.a.rwy, 387, 50, 43, white, 'right', 174)
      }
      clip(0, top, 400, bottom - top)
      g.translate(200, cy)
      arc(0, 0, radius, 180, 360, '#b8cfdd', mobile ? 7 : 3)
      if (!mobile) arc(0, 0, radius / 2, 180, 360, '#4c758b', 3)
      for (let i = -7; i <= 7; i++) {
        const angle = Math.floor(hdg / 10) * 10 + i * 10
        if (mobile && angle % 30) continue
        g.save()
        g.rotate((angle - hdg) * rad)
        fill(
          mobile ? -4 : -2,
          -radius,
          mobile ? 8 : 4,
          angle % 30 ? 11 : 21,
          white,
        )
        g.restore()
      }
      g.save()
      g.rotate(north)
      const x = -f.x * px,
        z = f.z * px
      for (const rw of c.geo?.others || [])
        line(
          '#5d7281',
          4,
          [x + rw[1] * px, z - rw[2] * px],
          [x + rw[3] * px, z - rw[4] * px],
        )
      const length = c.a.len * px
      fill(x - 13, z - length, 26, length, white)
      fill(x - 8, z - length, 16, length, '#1d3851')
      fill(x - 17, z - 6, 34, 6, mag)
      fill(x - 18, z - c.target * px, 36, 5, mag)
      g.setLineDash([14, 10])
      line(mag, 6, [x, z], [x, z + 350])
      g.restore()
      g.save()
      g.rotate(trackAngle(f) + north)
      line(teal, mobile ? 9 : 4, [0, 0], [0, 22 - radius])
      g.restore()
      let lastLabel = Infinity
      for (let i = next; i < gates.length; i++) {
        const dx = x + gates[i].x * px,
          dy = z - gates[i].z * px
        const u = dx * Math.cos(north) - dy * Math.sin(north)
        const v = dx * Math.sin(north) + dy * Math.cos(north)
        const active = i === next
        if (v < -207 || (!active && lastLabel - v < 40)) continue
        const color = active ? teal : '#99bcd3'
        arc(u, v, active ? 17 : 11, 0, 360, black, 12)
        arc(u, v, active ? 17 : 11, 0, 360, color, active ? 8 : 5)
        if (!mobile && v >= -196 && v < 15) {
          const lx = u + (u < 100 ? 56 : -56)
          fill(lx - 29, v - 19, 58, 38, active ? '#134944' : '#122735')
          readout('G' + (i + 1), lx, v + 13, 37, active ? white : '#d0e4ee')
          lastLabel = v
        }
      }
      const plane = [
        [0, -27],
        [0, 23],
      ]
      for (const [color, stroke] of [
        [black, 16],
        [yellow, mobile ? 11 : 8],
      ]) {
        line(color, stroke, ...plane)
        line(color, stroke, [-28, 7], [0, -7], [28, 7])
        line(color, stroke, [-10, 22], [10, 22])
      }
      g.restore()
      fill(0, bottom, 400, 400 - bottom, '#0c2130')
      if (mobile) {
        const dist = gates[next]
          ? 'G' + (next + 1) + ' ' + R(gates[next].z - f.z) + ' M'
          : c.takeoff
            ? R(alt) + ' FT'
            : f.z < 0
              ? (-f.z / 1000).toFixed(2) + ' KM'
              : R(c.target - f.z) + ' M'
        readout(dist, 200, 384, 94, white)
      } else {
        readout(range + ' KM', 13, 379, 44, cyan, 'left')
        readout(
          'GS ' + R(f.groundSpeed) + ' KT',
          387,
          379,
          41,
          white,
          'right',
          235,
        )
      }
      return
    }

    const center = 301,
      scale = 230 / (range * 1000)
    txt('GS ' + R(f.groundSpeed), 12, 26, 20, white, 'left')
    txt(c.a.id + ' ' + c.a.rwy, 388, 26, 20, cyan, 'right')
    txt(bearing(hdg) + '°', 200, 33, 25, teal)
    clip(0, 42, 400, 318)
    g.translate(200, center)
    for (const r of [58, 115, 173, 230])
      arc(0, 0, r, 180, 360, r === 230 ? white : '#718095', 1.6)
    for (let j = -12; j <= 12; j++) {
      const v = 5 * (j + Math.floor(hdg / 5))
      g.save()
      g.rotate((v - hdg) * rad)
      fill(0, -230, 2, v % 10 ? 9 : 16, white)
      if (v % 10 === 0) txt(bearing(v).slice(0, 2), 0, -239, 17)
      g.restore()
    }
    g.save()
    g.rotate(-f.heading * rad)
    const x = -f.x * scale,
      z = f.z * scale
    g.setLineDash([10, 7])
    line(mag, 2, [x, z], [x, z + 500])
    g.setLineDash([])
    const d = scale * c.a.len
    fill(x - 6, z - d, 12, d, white)
    fill(x - 3, z - d, 6, d, black)
    fill(x - 13, z - scale * c.target, 26, 3, mag)
    for (const [i, gate] of (c.gates || []).entries()) {
      if (i < (f.passed || 0)) continue
      const xx = x + gate.x * scale,
        yy = z - gate.z * scale
      arc(xx, yy, 10, 0, 360, i === (f.passed || 0) ? teal : cyan, 4)
      txt('G' + (i + 1), xx + 30, yy + 5, 17, white)
    }
    for (const rw of c.geo?.others || [])
      line(
        '#89a2b7',
        3,
        [x + rw[1] * scale, z - rw[2] * scale],
        [x + rw[3] * scale, z - rw[4] * scale],
      )
    g.restore()
    g.save()
    g.rotate(trackAngle(f) - f.heading * rad)
    line(teal, 2, [0, 0], [0, -208])
    g.restore()
    line(yellow, 4, [0, -23], [0, 18])
    line(yellow, 4, [-22, 6], [0, -7], [22, 6])
    line(yellow, 4, [-8, 18], [8, 18])
    txt(range + ' km', -154, -42, 18, cyan)
    g.restore()
    // Runway-relative wind measured at the aircraft. The runway windsock
    // can differ while crossing an urban edge, hillside or shoreline.
    const along=R(f.headwind ?? 0)
    txt('XW ' + R(f.wind) + ' KT', 12, 384, compact ? 22 : 20, white, 'left')
    txt((along < 0 ? 'TW ' : 'HW ') + Math.abs(along), 202, 384,
      compact ? 22 : 20, along < -4 ? yellow : cyan)
    txt(
      c.takeoff
        ? R(alt) + ' FT'
        : f.z < 0
          ? (-f.z / 1000).toFixed(2) + ' KM'
          : R(c.target - f.z) + ' M',
      387,
      384,
      20,
      teal,
      'right',
    )
  } else {
    const engineMode = reverseState(f, c)
    const rev = engineMode !== 'N1'
    const reserve = c.sortie?.id === 'reserve'
    const showLever = c.sortie?.id === 'flaps' && !f.ground && Number.isFinite(f.flapLever33)
    const bothOut = c.sortie?.powerOut
    const leftOut = bothOut || (f.thrustScale32 === 0.5 && !f.rightOut32)
    const n = bothOut ? 0 : fanSpeed(f)
    const skid = f.grip32 < 1
    if (mobile) {
      // Show the live fan alongside a failure on the tiny panel.
      const gear = f.gearJam32 ? 'JAM' : f.gear === 1 ? 'DN' : f.gear === 0 ? 'UP' : '…'
      const level = R((f.ground ? f.brakePressure : f.flaps) * 100)
      const accent = rev ? amber : teal
      const power = reserve && rev ? (f.reverse ?? 0) * 100 : n
      fill(0, 0, 400, 146, '#0c2130')
      if (bothOut) readout('BOTH OUT', 200, 91, 94, amber, 'center', 366)
      else if (f.rightOut32) {
        readout('L ' + R(n) + '%', 15, 91, 82, accent, 'left', 191)
        readout('R OUT', 385, 91, 82, amber, 'right', 163)
      } else if (leftOut) {
        readout('L OUT', 15, 91, 82, amber, 'left', 163)
        readout('R ' + R(n) + '%', 385, 91, 82, accent, 'right', 191)
      } else {
        readout(engineMode, 15, 91, 96, rev ? amber : cyan, 'left', 140)
        readout(R(power) + '%', 385, 91, 105, accent, 'right', 213)
      }
      fill(15, 109, 370, 21, '#52667a')
      fill(15, 109, 370 * clamp(power / 100), 21, accent)
      fill(370, 105, 9, 29, '#ff7858')
      if (reserve) {
        readout('SPLR', 12, 241, 92, white, 'left', 164)
        readout(spoilerState(f, c), 388, 241, 98, f.armed ? teal : amber, 'right', 195)
      } else {
        readout('GEAR', 12, 241, 96, white, 'left', 206)
        readout(gear, 388, 241, 105, gear === 'DN' ? teal : amber, 'right', 155)
      }
      fill(0, 268, 400, 132, '#0c2130')
      if (showLever) {
        readout('FLAPS', 100, 316, 51, white, 'center', 175)
        readout('LEVER', 300, 316, 51, cyan, 'center', 175)
        readout(level + '%', 100, 389, 80, f.flapJam33 ? amber : teal, 'center', 175)
        readout(R(f.flapLever33 * 100) + '%', 300, 389, 80, white, 'center', 175)
        return
      }
      readout(f.ground ? 'BRK' : 'FLP', 12, 368, 96, white, 'left', 148)
      readout(skid ? 'SKID' : level + '%', 388, 368, 104, skid ? amber : teal, 'right', 216)
      return
    }
    if (brief) {
      // The open panel retains all five systems.
      fill(0, 0, 400, 56, '#0c2130')
      readout(engineMode === 'STOW' ? 'STOWING' : rev ? 'REVERSE' : 'N1 %', 200, 44, 48, rev ? amber : cyan)
    } else txt('ENGINE  /  SYSTEMS', 200, 30, 23, cyan)
    for (const x of [101, 299]) {
      const y = 134
      const failed = bothOut || (x === 101 ? leftOut : f.rightOut32)
      const angle = 168 + 2.05 * (failed ? 0 : n)
      arc(x, y, 72, 168, 374, '#52667a', brief ? 12 : 7)
      arc(x, y, 72, 168, angle, teal, brief ? 12 : 8)
      arc(x, y, 73, 365, 374, '#ff4938', brief ? 12 : 8)
      const a = angle * rad
      line(
        white,
        brief ? 7 : 3,
        [x, y],
        [x + 65 * Math.cos(a), y + 65 * Math.sin(a)],
      )
      if (failed) {
        fill(x - 62, y - 22, 124, 49, '#0c2130')
        readout('OUT', x, y + 17, 45, amber, 'center', 118)
      } else if (brief) {
        fill(x - 62, y - 22, 124, 49, '#0c2130')
        readout(n.toFixed(1), x, y + 19, 48, teal, 'center', 118)
      } else {
        fill(x - 48, 117, 96, 37, '#10202d')
        txt(n.toFixed(1), x, 146, 31, teal)
        txt(rev ? engineMode : 'N1 %', x, 179, 18, rev ? amber : cyan)
      }
    }
    for (const [i, [title, value, ok]] of [
      [
        'GEAR',
        f.gearJam32 ? 'JAMMED' : f.gear === 1 ? 'DOWN' : f.gear === 0 ? 'UP' : 'TRANSIT',
        !f.gearJam32 && f.gear === 1,
      ],
      ['FLAPS', R(f.flaps * 100) + '%', showLever ? !f.flapJam33 : f.flaps === 1],
      showLever
        ? ['LEVER', R(f.flapLever33 * 100) + '%', true]
        : ['SPOILERS', spoilerState(f, c), (!c.real && !reserve) || f.armed],
      ['BRAKE', skid ? 'SKID' : R(f.brakePressure * 100) + '%', !skid],
      reserve && f.ground
        ? ['REVERSE', R((f.reverse ?? 0) * 100) + '%', engineMode !== 'STOW']
        : f.ground && f.slipRisk32 != null
          ? ['SKID RISK', R(f.slipRisk32 * 100) + '%', !(f.release32 || skid)]
          : ['AOA', (f.alpha || 0).toFixed(1) + '°', !(f.stall || f.nearStall)],
    ].entries()) {
      if (smallTray) {
        const y = 167 + i * 46
        if (i % 2 === 0) fill(5, y, 390, 46, '#132632')
        readout(title, 14, y + 35, 37, white, 'left', 171)
        readout(value, 386, y + 35, 39, ok ? teal : amber, 'right', 188)
        continue
      }
      if (i % 2 === 0) fill(9, 192 + i * 39, 381, 36, '#132632')
      txt(title, 21, 219 + i * 39, compact ? 26 : 22, white, 'left')
      txt(
        value,
        379,
        219 + i * 39,
        compact ? 27 : 24,
        ok ? teal : amber,
        'right',
      )
    }
  }
}

// A small cached relief chart in the same great-circle, along-track
// coordinate system as the flight model. Decoded route tiles are reused.
const layers = new WeakMap()
function terrainChart(r, depth, origin) {
  if (!r.sample || typeof document === 'undefined') return
  if (!layers.has(r)) layers.set(r, new Map())
  const cache = layers.get(r),
    key = depth
  let layer = cache.get(key)
  if (
    !layer ||
    layer.at > origin ||
    layer.at < origin - depth * 0.26 ||
    layer.version !== r.version
  ) {
    const cv = document.createElement('canvas'),
      w = 96
    cv.width = w
    cv.height = w
    const ctx = cv.getContext('2d'),
      img = ctx.createImageData(w, w)
    const size = depth / 244
    for (let j = 0; j < w; j++) {
      let last
      for (let i = 0; i < w; i++) {
        const x = ((400 * (i + 0.5)) / w - 200) * size
        const s = origin + (370 - (408 * (j + 0.5)) / w) * size
        const q = r.sample(x, s),
          k = 4 * (j * w + i)
        const sea =
          q.sea ||
          (q.missing && q.colors && q.colors[q.n + 2] > q.colors[q.n + 1] + 18)
        const altitude = clamp((q.h - 420) / 3000)
        const texture = q.colors ? q.colors[q.n] / 24 : 0
        const shadow = clamp((q.h - (last ?? q.h)) * 0.06, -19, 26)
        const a = altitude + texture * 0.02
        img.data[k] = sea ? 5 : 8 + a * 46 + shadow
        img.data[k + 1] = sea ? 27 : 36 + a * 8 + texture + shadow
        img.data[k + 2] = sea ? 54 : 41 + a * 6 + shadow
        img.data[k + 3] = 255
        last = q.h
      }
    }
    ctx.putImageData(img, 0, 0)
    layer = { cv, at: origin, version: r.version }
    if (cache.size > 3) cache.clear()
    cache.set(key, layer)
  }
  return layer
}
