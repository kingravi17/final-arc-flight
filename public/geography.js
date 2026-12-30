import {readPeaks54} from './peaks54.js'
import {readRange50,highlands50} from './range50.js'
import {readRelief54,terrain54} from './ladakh54.js'
import {fetchTwin44,merge44} from './twin44.js'
import {addSurvey38} from './survey38.js'
import { extendSurvey,relief46,lattice46 } from './diversion34.js'
import { cityTerrain46 } from './cityTerrain46.js'
import { clamp } from './flight.js'
import {pack39} from './packs39.js'
const cache = new Map(),versions=new Map()
async function elevationGrid46(id) {
  if(typeof document==='undefined')return null
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),5000)
  try{return await cityTerrain46(id,controller.signal)}
  catch{return null}
  finally{clearTimeout(timeout)}
}
export async function loadSite(a) {
  const revision=pack39(a.id)?.id
  const key=a.id==='IXL' && a.leh54 ? 'IXL-practice07' : a.id
  if (cache.has(key)&&versions.get(key)===revision) {
    const site=cache.get(key)
    cache.delete(key)
    cache.set(key,site)
    return site
  }
  versions.set(key,revision)
  const layer=fetchTwin44(a.id)
  const grid=elevationGrid46(a.id)
  const ridges=readRange50(a.id)
  const local=readRelief54(a.id)
  const peaks=readPeaks54(a)
  const request = import(`./site-${a.id}.js`)
    .then(({ default: data }) => addSurvey38(decode(data, a)))
    .then(async m=>{
      const [data,values,range,profile,backdrop]=await Promise.all([layer,grid,ridges,local,peaks])
      if(backdrop)m.peaks54=backdrop
      if(profile){
        // Install before the runway registration. All downstream users
        // see one elevation function, including buildings and terrain contact.
        m.altitude=gradeAirport(a,terrain54(profile))
        m.relief54=true
      }
      const city=highlands50(range,relief46(m,values))
      if(range)m.range50=true
      const {vertex46,...surface}=extendSurvey(a,m.altitude,m.ground,city)
      Object.assign(m,surface)
      // Pass raw node heights through the survey registration once. Snap
      // to the rendered triangular lattice afterwards, in game coordinates.
      if(vertex46)m.altitude=vertex46
      if(data){
        try{merge44(m,data,undefined,a.leh54)}catch(e){console.warn('Airport detail unavailable',e)}
      }
      if(vertex46){
        m.altitude=lattice46(m.altitude)
        m.cityTerrain46=!!values
      }
      if(cache.get(key)===request&&((revision&&!m.pack39)||(typeof document!=='undefined'&&!m.twin44)))cache.delete(key)
      return m
    })
    .catch((e) => {
      console.warn('Local generic scenery for ' + a.id, e)
      if(cache.get(key)===request)cache.delete(key)
      return null
    })
  cache.set(key, request)
  // A decoded city can contain tens of thousands of footprints. Keep both ends
  // of a route and the next airport while it is loading.
  if(cache.size>3){
    const oldest=cache.keys().next().value
    cache.delete(oldest)
    versions.delete(oldest)
  }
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
  return { ...data, cover, dem, altitude:gradeAirport(a,terrain), ground, mountain49:a.type==='mountains' }
}
function gradeAirport(a,terrain){
  const base = a.elev * 0.3048
  const altitude = (x, z) => {
    const d = Math.abs(x)
    const airport =
      clamp((d - 540) / 650) + clamp((Math.max(-z, z - a.len) - 80) / 610)
    let h = clamp(airport) * Math.max(-base - 1, terrain(x, z) - base)
    // Preserve a playable straight final at sites with curved real approaches.
    const cap = Math.max(0, -z * 0.033 - 9) + Math.max(0, d - 215) * 0.95
    // The former arrival cap projected a zero-height slot through the
    // far valley wall. Preserve the entire touchdown and overrun area.
    // Beyond it, allow a shallow departure slope and restore the outer
    // shoulders smoothly, using this same height for rendering and contact.
    if(a.type==='mountains' && z>a.len+520){
      const past=z-a.len-520
      const rise=past*.032
      const shoulder=clamp((d-265)/1160)*clamp(past/1800)
      return Math.min(h,cap+rise+shoulder*shoulder*Math.max(0,h-cap-rise))
    }
    return Math.min(h, cap)
  }
  return altitude
}
