import {addSurvey38} from './survey38.js'
import { extendSurvey } from './diversion34.js'
import { clamp } from './flight.js'
import {pack39} from './packs39.js'
const cache = new Map(),versions=new Map()
export async function loadSite(a) {
  const revision=pack39(a.id)?.id
  if (cache.has(a.id)&&versions.get(a.id)===revision) return cache.get(a.id)
  versions.set(a.id,revision)
  const request = import(`./site-${a.id}.js`)
    .then(({ default: data }) => addSurvey38(decode(data, a)))
    .then(m=>{
      if(revision&&!m.pack39&&versions.get(a.id)===revision)cache.delete(a.id)
      return m
    })
    .catch((e) => {
      console.warn('Local generic scenery for ' + a.id, e)
      cache.delete(a.id)
      return null
    })
  cache.set(a.id, request)
  return request
}
function decode(data, a) {
  const cover = new Uint8Array(384 * 384),
    dem = new Int16Array(145 * 145)
  let i = 0
  for (const k of atob(data.land)) {
    const v = k.charCodeAt(0),
      n = 1 + (v & 15)
    cover.fill(v >> 4, i, i + n)
    i += n
  }
  if (i !== cover.length) throw Error('Land cover grid')
  let height = 0,
    n = 0,
    bits = 0
  i = 0
  for (const k of atob(data.heights)) {
    const v = k.charCodeAt(0)
    n |= (v & 127) << bits
    bits += 7
    if (v < 128) {
      height += n & 1 ? -(n + 1) : n
      dem[i++] = height
      bits = n = 0
    }
  }
  if (i !== dem.length) throw Error('Elevation grid')
  const ground = (x, z) =>
    cover[
      clamp(Math.floor(x / 40 + 192), 0, 383) +
        384 * clamp(Math.floor(z / 40 + 192), 0, 383)
    ]
  const terrain = (x, z) => {
    const u = clamp(x / 135 + 72, 0, 143.999),
      v = clamp(z / 135 + 72, 0, 143.999)
    const a0 = Math.floor(u),
      b = Math.floor(v),
      ax = u - a0,
      az = v - b,
      j = a0 + b * 145
    return (
      (1 - az) * ((1 - ax) * dem[j] + ax * dem[j + 1]) +
      az * ((1 - ax) * dem[j + 145] + ax * dem[j + 146])
    )
  }
  const base = a.elev * 0.3048
  const altitude = (x, z) => {
    const d = Math.abs(x)
    const airport =
      clamp((d - 540) / 650) + clamp((Math.max(-z, z - a.len) - 80) / 610)
    let h = clamp(airport) * Math.max(-base - 1, terrain(x, z) - base)
    // Preserve a playable straight final at sites with curved real approaches.
    const cap = Math.max(0, -z * 0.033 - 9) + Math.max(0, d - 215) * 0.95
    return Math.min(h, cap)
  }
  return { ...data, cover, dem, ...extendSurvey(a, altitude, ground) }
}
