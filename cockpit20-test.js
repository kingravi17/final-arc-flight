import test from 'node:test'
import assert from 'node:assert/strict'
import { glass } from './public/displays.js'
import {
  glassDensity, cockpitLens, windshieldPost,
  approachMagnification, commandDeck, precisionScan, runwayGlance, followGlance
} from './public/cockpit.js'

const lens = degrees => Math.tan(degrees * Math.PI / 360)

test('Strong-wind portrait approaches frame the runway without steering the aircraft', () => {
  const rad = Math.PI / 180
  for (const [w,h] of [[320,568],[390,844],[430,932],[390,488]]) {
    for (const side of [-1, 1]) {
      const f = Object.freeze({x: -123 * side, z: -4080, heading: -7.7 * side})
      const c = Object.freeze({cross: 22 * side})
      const glance = runwayGlance(w,h,c,f)
      assert.ok(glance * side > 4.9 * rad && Math.abs(glance) < 5.6 * rad)
      const error = Math.atan2(-f.x, -f.z) - f.heading * rad - glance
      const normalizedX = Math.tan(error) * (1 + approachMagnification(w,h,c.cross)) /
        ((w/h) * lens(cockpitLens(w,h)))
      assert.ok(Math.abs(normalizedX) < 0.35)
      assert.ok(normalizedX * side > 0)
    }
  }
})

test('The runway glance fades on short final and leaves other missions and camera sizes alone', () => {
  const f={x:-100,z:-3900,heading:-7}
  const c={cross:23}
  const angle = (opts={}, pose={}) => runwayGlance(390,844,{...c,...opts},{...f,...pose})
  assert.ok(angle() > angle({}, {z:-520}) && angle({}, {z:-520}) > 0)
  for (const pose of [{z:-180},{z:30},{ground:true},{impact:true},{heading:175}])
    assert.equal(Math.abs(angle({},pose)),0)
  for (const opts of [{cross:8},{takeoff:true},{gates:[{}]},{sector:1}])
    assert.equal(angle(opts),0)
  assert.equal(runwayGlance(844,390,c,f),0)
  assert.equal(runwayGlance(768,1024,c,f),0)
  assert.equal(angle({takeoff:true,sector:2}),angle())
})

test('Head motion settles identically at different frame rates and resets on restart', () => {
  for (const fps of [24,30,60,120]) {
    const state={}
    assert.equal(followGlance(state,0,0),0)
    for(let frame=1;frame<=fps;frame++) followGlance(state,.09,frame/fps)
    assert.ok(Math.abs(state.angle - .09 * (1-Math.exp(-4.5))) < 1e-10)
    assert.equal(followGlance(state,-.03,0),-.03)
  }
})

test('Expanded attitude display changes the cabin scan to signed glide and centreline deviations', () => {
  const z = -2800
  const reference = (300 - z) * 0.0524
  const f = { x: -17.1, z, h: reference }
  assert.deepEqual(precisionScan(f, {}), ['GLIDE FT', '0', '17 m L', false])
  assert.deepEqual(precisionScan({ ...f, h: reference + 30, x: 9.1 }, {}),
    ['GLIDE FT', '+98', '9 m R', true])
  assert.deepEqual(precisionScan({ ...f, h: reference - 4, x: 0.1 }, {route: {}, sector: 2}),
    ['GLIDE FT', '-13', '0 m', false])
})

test('Takeoff, navigation and rollout avoid misleading approach cues', () => {
  const f = {x: 8, z: -20, wind: -21.2, groundSpeed: 94.4}
  for (const c of [{ takeoff: true }, {route: {}, sector: 1}, {gates: [{}]}])
    assert.deepEqual(precisionScan(f, c), ['WIND KT', '21', '8 m R', false])
  assert.deepEqual(precisionScan({...f, ground:true},{}), ['GS KT', '94', '8 m R', false])
  assert.deepEqual(precisionScan({...f, rolling:true},{}), ['GS KT', '94', '8 m R', false])
})

test('Split PFD leaves knots and vertical speed to the HUD and expands the attitude window', () => {
  function capture(split) {
    const labels = []
    let aperture
    const context = new Proxy({
      canvas: { width: 400, height: 400 },
      fillText: text => labels.push(String(text)),
      rect: (x, y, w, h) => { aperture = h },
      createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (ctx, name) => ctx[name] ?? (() => {}) })
    const f = { h: 230, base: 39, heading: -8, v: 138, vs: -3.82, roll: 4, x: 0, z: -4000 }
    glass(context, f, { a: { hdg: 90 } }, 0, 0, true, false, true, false, split)
    return { labels, aperture }
  }
  const regular = capture(false)
  const split = capture(true)
  for (const label of ['KT', 'FT/MIN', '138', '-752']) {
    assert.ok(regular.labels.includes(label))
    assert.ok(!split.labels.includes(label))
  }
  assert.deepEqual(split.labels, ['HDG', 'MSL FT', '082°', '794'])
  assert.ok(split.aperture >= 1.3 * regular.aperture)
})

test('Compact decks use large digits on short and narrow phones', () => {
  for (const h of [320, 360, 390, 430]) {
    assert.equal(glassDensity(h, lens(62), 0.4, -0.11, 0), 'micro')
    assert.equal(glassDensity(h, lens(66), 0.12, 0.18, 0.125), 'micro')
  }
  assert.equal(glassDensity(568, lens(78), 0.67, -0.014, 0.17), 'micro')
  assert.equal(glassDensity(844, lens(78), 0.86, -0.014, 0.04), 'micro')
})

test('Cockpit glass fits projected size on a laptop, raised seat and desktop', () => {
  assert.equal(glassDensity(768, lens(66), 0.063, -0.014, 0.308), 'dial')
  assert.equal(glassDensity(900, lens(66), 0.185, 0.095, 0.2), 'dial')
  assert.equal(glassDensity(1080, lens(66), 0.063, -0.014, 0.308), 'dial')
  assert.equal(glassDensity(1440, lens(66), 0.063, -0.014, 0.308), 'tapes')
  assert.equal(glassDensity(2160, lens(66), 0.185, 0.095, 0.2), 'tapes')
})

test('Crabbed approaches clear the portrait windshield in both seats', () => {
  for (const [w, h] of [[320, 568], [390, 844], [412, 915], [768, 1024]]) {
    for (const high of [false, true]) {
      commandDeck(high ? 'seat-high' : 'seat-low')
      const frame = Math.min((w - 97) / 0.91, 0.43 * h)
      const dist = high ? 0.12 : Math.max(0.08, h / (2 * lens(78) * frame) - 0.76)
      const post = windshieldPost(w / h, lens(78), dist, w < 560)
      // Allow for the pillar width and upper-windshield rake.
      const glass = (post - 0.155 - 0.115) / (1.15 + dist) / lens(78)
      for (const cross of [-25, -22, 0, 12, 22, 25]) {
        const crab = Math.asin(Math.abs(cross) * 0.82 / 140)
        const threshold = crab + Math.atan2(135 + 30, 4550)
        const image = Math.tan(threshold) * (1 + approachMagnification(w, h, cross)) /
          lens(cockpitLens(w, h))
        assert.ok(image < Math.min(glass, w / h), [w, h, high, cross].join(' '))
      }
    }
  }
  commandDeck('seat-low')
  assert.equal(approachMagnification(390, 844, 8), 0.24)
  assert.equal(approachMagnification(844, 390, 25), 0.34)
})

