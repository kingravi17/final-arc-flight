import { airportLight37, skyLongitude37 } from './daylight37.js'
import { random } from './flight.js'
// Ray-marched upper hemispheres, baked in the scenery notebook. Decode only
// the selected weather. Keep the last two images for rapid retries and routes.
const domes = new Map(), pending = new Map()
export function skyPreset(c) {
  if (/^(Storm|Rain)$/.test(c.vis)) return 'overcast'
  return /^(Dawn|Dusk)$/.test(c.time) ? 'amber' : 'clear'
}
export const hasSky = (c) => domes.has(skyPreset(c))
async function decode(path) {
  const image = new Image()
  image.decoding = 'async'
  image.src = path
  await image.decode()
  return image
}
export function skyFor(c) {
  const key = skyPreset(c)
  if (hasSky(c)) return Promise.resolve(true)
  if (typeof Image !== 'function') return Promise.resolve(false)
  if (!pending.has(key)) {
    const path = '/' + key + '24'
    const touch = !!globalThis.matchMedia?.('(pointer: coarse)')?.matches
    const task = decode(path + (touch ? '-1' : '') + '.webp')
      .catch(() => touch ? decode(path + '.webp') : Promise.reject())
      .catch(() => decode('/' + key + '17.webp'))
      .then((image) => ({ image, full: true }))
      .catch(async () => ({ image: await decode('/sky14.webp'), full: false }))
      .then((value) => {
        if (domes.size >= 2) domes.delete(domes.keys().next().value)
        domes.set(key, value)
        return true
      })
      .catch(() => false)
      .finally(() => pending.delete(key))
    pending.set(key, task)
  }
  return pending.get(key)
}
// Legacy previews may still await this thenable. Keep it lazy.
export const skyReady = { then(resolve, reject) { return skyFor({time:'Day'}).then(resolve, reject) } }

// The visible sun and moon share the bearing and elevation of the scene
// light. The same two slopes govern distant building and tree shadows.
export function solarVector(c) {
  return airportLight37(c).direction
}

export function skyPainter(c, horizon) {
  const night = c.time === 'Night',
    low = c.time === 'Dusk' || c.time === 'Dawn',
    storm = c.vis === 'Storm',
    wet = storm || c.vis === 'Rain',
    fog = c.vis === 'Fog'
  return (g, w, h) => {
    const rng = random(c.seed + 775)
    const gradient = (keys) => {
      const grad = g.createLinearGradient(0, 0, 0, h * 0.5)
      for (const [y, value] of keys) grad.addColorStop(y, value)
      g.fillStyle = grad
      g.fillRect(0, 0, w, h)
    }
    g.save()
    gradient([
      [0, night ? '#030818' : low ? '#192b45' : '#164887'],
      [0.72, night ? '#101d36' : low ? '#a25d71' : '#5998ca'],
      [1, horizon],
    ])
    const dome = domes.get(skyPreset(c))
    if (dome) {
      const source = dome.image
      g.save()
      if (dome.full) {
        // The brightest portion of the amber hemisphere is at u=.822.
        // Keep it behind the simulated sun for either runway direction.
        const turn=skyLongitude37(solarVector(c))-.822+
          (rng()-.5)*(wet?.62:low?.008:.09)
        const shift = Math.round(w * turn)
        for (let i = -1; i <= 1; i++)
          g.drawImage(source, shift + i * w, 0, w, h / 2)
      } else {
        // Tilt the cloud distribution independently of the aircraft, per airport.
        const width = w / 2,
          start = width * (0.13 + 0.56 * rng())
        g.translate(start, 0)
        for (let i = -1; i <= 1; i++) {
          g.save()
          g.translate((i + (i !== 0 ? 1 : 0)) * width, 0)
          if (i !== 0) g.scale(-1, 1)
          g.drawImage(source, 0, 0, width + 0.5, h * 0.502)
          g.restore()
        }
      }
      g.restore()
      if (night || (!dome.full && (low || wet))) {
        g.globalCompositeOperation = 'multiply'
        gradient(
          night
            ? [
                [0, '#0a152c'],
                [0.72, '#223656'],
                [1, wet ? '#56759b' : '#3f536d'],
              ]
            : wet
              ? [
                  [0, '#536174'],
                  [0.81, '#8b9197'],
                  [1, '#abb4be'],
                ]
              : [
                  [0, '#392651'],
                  [0.6, '#af7490'],
                  [0.91, '#ff9c68'],
                  [1, '#ffc27e'],
                ],
        )
        g.globalCompositeOperation = 'source-over'
        if (low && !night && !wet)
          gradient([
            [0, '#2b174528'],
            [0.59, '#751c6036'],
            [0.91, '#f8662138'],
            [1, '#fca455a1'],
          ])
      }
    }
    // Low urban light reflected by the cloud base. Preserve darkness at sea.
    if (night && !c.carrier && ['city','coast','desert'].includes(c.a?.type)) {
      g.save()
      g.globalCompositeOperation='screen'
      const city= g.createRadialGradient(.75*w,.51*h,0,.75*w,.51*h,.17*h)
      city.addColorStop(0,'#ff98423c')
      city.addColorStop(.42,'#ed924e19')
      city.addColorStop(1,'#ef865400')
      g.translate(.75*w,0)
      g.scale(2.8,1)
      g.translate(-.75*w,0)
      g.fillStyle=city
      g.fillRect(0,0,w,h/2)
      g.restore()
    }
    if (night && !wet) {
      for (let i = 0; i < 1600; i++) {
        const y = rng() * 0.43
        g.fillStyle = 'rgba(227,236,255,' + rng() * (1 - 2 * y) + ')'
        const d = rng() * 1.25 + 0.6
        g.fillRect(rng() * w, y * h, 2 * d, d)
      }
    }
    if (!wet) {
      const direction=solarVector(c)
      const [dx,dy,dz]=direction
      const centre=skyLongitude37(direction)
      const radius=.1/Math.hypot(dx,dz)
      // Draw only the neighbouring copy intersected by the halo.
      for(let n=centre>1-radius?-1:0;n<=(centre<radius?1:0);n++){
        g.save()
        g.globalAlpha = fog ? .12 : c.vis==='Haze' ? .57 : c.wet ? .75 : 1
        g.translate(w*(centre+n),h*(Math.acos(dy)/Math.PI))
        g.scale(w / (2048 * Math.hypot(dx, dz)), h / 1024)
        g.globalCompositeOperation = 'screen'
        const glow = g.createRadialGradient(0, 0, 2, 0, 0, low ? 196 : 142)
        for (const [r, col] of [
          [0, '#fffde2'],
          [0.06, night ? '#dcefff95' : '#ffebace0'],
          [0.27, night ? '#b1dbff30' : low ? '#ff9947bc' : '#ffec9f73'],
          [1, '#ffba6500'],
        ])
          glow.addColorStop(r, col)
        g.fillStyle = glow
        g.fillRect(-200, -200, 400, 400)
        g.beginPath()
        g.arc(0, 0, low ? 5 : 3.6, 0, Math.PI * 2)
        g.fillStyle = '#fffdeb'
        g.fill()
        g.restore()
      }
    }
    if (wet)
      gradient([
        [0, night ? '#071225b3' : storm ? '#19243792' : '#343f4f3b'],
        [0.9, night ? '#0712254c' : storm ? '#35415752' : '#70798222'],
        [1, horizon],
      ])
    gradient([
      [0, horizon + '00'],
      [fog ? 0.38 : wet ? 0.67 : 0.84, horizon + '00'],
      [0.94, horizon + (fog ? 'dc' : wet ? '98' : '18')],
      [1, horizon],
    ])
    g.restore()
  }
}
