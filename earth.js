import coords from './coords.js'
import { clamp } from './flight.js'
const rad = Math.PI / 180,
  R = 6371000
export function position(r, s, x = 0) {
  const [a, b] = coords[r.from.id],
    v = a * rad,
    t = s / R,
    h = r.course * rad
  const lat = Math.asin(
    clamp(
      Math.sin(v) * Math.cos(t) + Math.cos(v) * Math.sin(t) * Math.cos(h),
      -1,
      1,
    ),
  )
  const lng =
    b * rad +
    Math.atan2(
      Math.sin(h) * Math.sin(t) * Math.cos(v),
      Math.cos(t) - Math.sin(v) * Math.sin(lat),
    )
  const course = Math.atan2(
    Math.sin(h) * Math.cos(v),
    Math.cos(v) * Math.cos(h) * Math.cos(t) - Math.sin(v) * Math.sin(t),
  )
  const p = lat - (x * Math.sin(course)) / R
  return {
    lat: p / rad,
    lon:
      (((lng + (x * Math.cos(course)) / (R * Math.max(0.01, Math.cos(lat)))) /
        rad +
        540) %
        360) -
      180,
    course: (course / rad + 360) % 360,
  }
}
export function corridor(r, places) {
  const [a, b] = coords[r.from.id].map((x) => x * rad)
  const list = []
  for (const [name, lat, lon, pop, country] of places) {
    const u = lat * rad,
      d = lon * rad - b
    const arc = Math.acos(
      clamp(
        Math.sin(a) * Math.sin(u) + Math.cos(a) * Math.cos(u) * Math.cos(d),
        -1,
        1,
      ),
    )
    const dir =
      Math.atan2(
        Math.sin(d) * Math.cos(u),
        Math.cos(a) * Math.sin(u) - Math.sin(a) * Math.cos(u) * Math.cos(d),
      ) -
      r.course * rad
    const x = R * Math.asin(clamp(Math.sin(arc) * Math.sin(dir), -1, 1))
    if (Math.abs(x) > 85000) continue
    const s = R * Math.atan2(Math.sin(arc) * Math.cos(dir), Math.cos(arc))
    if (s >= -30000 && s <= r.length + 30000)
      list.push({ name, country, pop, s, x })
  }
  return list
}
function pixel({ lat, lon }) {
  return [
    ((lon + 180) * 8192) / 360,
    clamp(
      (1 - Math.asinh(Math.tan(clamp(lat, -85, 85) * rad)) / Math.PI) * 4096,
      0,
      8191,
    ),
  ]
}
async function pixels(path, mono) {
  const img = new Image()
  img.src = path
  await img.decode()
  const cv = document.createElement('canvas')
  cv.width = img.width
  cv.height = img.height
  const g = cv.getContext('2d')
  g.drawImage(img, 0, 0)
  const data = g.getImageData(0, 0, img.width, img.height).data
  cv.width = cv.height = 1
  if (!mono) return data
  const out = new Uint8Array(data.length / 4)
  for (let j = 0; j < out.length; j++) out[j] = data[j * 4]
  return out
}
let colors
export async function prepare(r) {
  // Retain only decoded data around the current part of the route. The service worker
  // keeps requested source tiles on disk so a repeat flight can reuse downloaded scenery.
  const tiles = new Map(),
    loading = new Map(),
    failed = new Set()
  let anchor, wanted
  r.version = 0
  function advance(s) {
    const next = Math.floor(Math.max(0, s) / 120000)
    if (next === anchor) return
    anchor = next
    const start = anchor * 120000
    wanted = new Set()
    const end = Math.min(start + 1020000, r.length + 160000)
    for (let offset = -180000; start + offset <= end; offset += 30000) {
      for (const x of [-180000, -90000, 0, 90000, 180000]) {
        const [i, j] = pixel(position(r, start + offset, x))
        wanted.add((i >> 10) + '-' + (j >> 10))
      }
    }
    for (const id of tiles.keys()) if (!wanted.has(id)) tiles.delete(id)
    for (const id of wanted) {
      if (tiles.has(id) || loading.has(id) || failed.has(id)) continue
      loading.set(
        id,
        pixels('./dem-' + id + '.png', true)
          .then((data) => {
            if (wanted.has(id)) {
              tiles.set(id, data)
              r.version++
            }
          })
          .catch(() => {
            failed.add(id)
            r.partial = true
          })
          .finally(() => loading.delete(id)),
      )
    }
  }
  r.advance = advance
  advance(0)
  await Promise.all([
    import('./cities.js')
      .then((m) => (r.cities = corridor(r, m.default)))
      .catch(() => (r.cities = [])),
    colors
      ? null
      : pixels('./biome.jpg', false)
          .then((a) => (colors = a))
          .catch(() => {}),
    ...loading.values(),
  ])
  r.partial = failed.size > 0 || !colors || !r.cities.length

  r.sample = (x, s) => {
    const point = position(r, s, x)
    const [i, j] = pixel(point)
    const tile = tiles.get((i >> 10) + '-' + (j >> 10))
    let h = 0,
      sea = false
    if (tile) {
      const k = (i & 1023) + (j & 1023) * 1024
      const a = i % 1,
        b = j % 1,
        u = (i & 1023) === 1023 ? 0 : 1,
        v = (j & 1023) === 1023 ? 0 : 1024
      const value =
        (1 - b) * ((1 - a) * tile[k] + a * tile[k + u]) +
        b * ((1 - a) * tile[k + v] + a * tile[k + v + u])
      sea = value < 0.5
      h = Math.max(0, (value - 1) * 32)
    }
    const n =
      4 *
      (Math.floor((point.lon + 180) * 15) +
        5400 * clamp(Math.floor((90 - point.lat) * 15), 0, 2699))
    return { h, sea, n, colors, missing: !tile }
  }
}
// Smooth value noise for the gaps between kilometre-scale DEM samples. Reuse
// one height function for visual meshes, radar altitude and terrain collision.
function ridge(u, v) {
  const a = Math.floor(u),
    b = Math.floor(v)
  const smooth = (t) => t * t * (3 - 2 * t)
  const i = smooth(u - a),
    j = smooth(v - b)
  function hash(x, y) {
    let n = Math.imul(x, 1103515245) ^ Math.imul(y, 951274213)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  return (
    (hash(a, b) * (1 - i) + hash(a + 1, b) * i) * (1 - j) +
    (hash(a, b + 1) * (1 - i) + hash(a + 1, b + 1) * i) * j
  )
}
export function routeHeight(r, x, s, h) {
  const d = r.length - s,
    dist = Math.min(Math.abs(s), Math.abs(d))
  const mountain = clamp((h - 350) / 2350)
  const profile = mountain
    ? ridge(0.00024 * x - 0.00031 * s, 0.00024 * s + 0.00031 * x)
    : 0.5
  if (mountain) {
    const folds = ridge(0.00075 * x + 0.00023 * s, 0.00075 * s - 0.00023 * x)
    const height = 1 - Math.abs(profile * 2 - 1)
    h += mountain * (690 * (height - 0.68) + 340 * (folds - 0.5))
  }
  // Blend the coarse grid into each airport's graded approach corridor.
  const cap = Math.min(
    r.from.elev * 0.3048 + Math.max(0, s - 1200) * 0.086,
    r.to.elev * 0.3048 + Math.max(0, r.length - s) * 0.039,
  )
  // Keep an unobstructed approach, with asymmetric shoulders instead of a
  // ruler-straight trench through high ground. Match the airport grid at handoff.
  const bends = mountain * clamp((dist - 7200) / 3400)
  const erosion = bends > 0 ? ridge(0.00032 * s, 0.00021 * x) - 0.5 : 0
  const width = 450 + bends * (820 + 1080 * erosion)
  const bend = 1080 * erosion * bends
  const shoulder = Math.max(0, Math.abs(x + bend) - width)
  const wall = shoulder * (0.2 + 0.48 * profile)
  const floor = Math.max(
    0,
    cap -
      mountain * (55 + 180 * profile) * clamp(dist / 9000) -
      bends * (124 + 149 * erosion),
  )
  let y = Math.min(h, floor + wall)
  if (dist < 15100 && Math.abs(x) < 9200) {
    const departure = Math.abs(s) < Math.abs(d)
    const site = departure ? r.originGeo : r.destGeo
    if (site) {
      const relative = site.altitude(x, departure ? s : -d)
      const local = relative + (departure ? r.from : r.to).elev * 0.3048
      const t =
        clamp((11700 - dist) / 4900) * clamp((9200 - Math.abs(x)) / 2100)
      y += (local - y) * t * t * (3 - 2 * t)
    }
  }
  return Math.min(
    y,
    cap + Math.max(wall, Math.max(0, Math.abs(x) - 215) * 0.95),
  )
}
export function routeSurface(r) {
  const altitude = (x, z) =>
    routeHeight(r, x, z + 5000, r.sample?.(x, z + 5000).h || 0)
  return { altitude, ground: (x, z) => (r.sample?.(x, z + 5000).sea ? 7 : 1) }
}
export function nearby(r, f) {
  const p = position(r, f.s, f.x)
  let nearest = null,
    distance = 85000
  for (const city of r.cities || []) {
    if (Math.abs(city.s - f.s) > distance) continue
    const d = Math.hypot(city.x - f.x, city.s - f.s)
    if (d < distance) {
      nearest = city
      distance = d
    }
  }
  return [
    p.lat.toFixed(2) + '° ' + p.lon.toFixed(2) + '°',
    nearest
      ? nearest.name +
        ', ' +
        nearest.country +
        ' · ' +
        Math.round(distance / 1000) +
        ' km'
      : '',
  ]
}
