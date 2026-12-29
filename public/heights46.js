// Optional, same-origin height refinements for the shipped vector snapshot.
// A worker serves one flight. Read only the active city, and keep its data
// off the animation thread. Missing, partial or stale maps keep tile heights.
import {snapshot45} from './coverage45.js'
let last
export async function loadHeights46(id){
  if(!/^[A-Z]{3}$/.test(id))return null
  if(last?.id===id)return last.promise
  const promise=(async()=>{
    const ctl=new AbortController()
    const timer=setTimeout(()=>ctl.abort(),2200)
    try{
      const response=await fetch(new URL('./height46-'+id+'.json',import.meta.url),
        {signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
      if(!response.ok||Number(response.headers.get('Content-Length'))>3600000)return null
      const item=await response.json()
      if(item.id!==id||item.v!==1||item.snapshot!==snapshot45)return null
      return item.tiles||null
    }catch{return null}
    finally{clearTimeout(timer)}
  })()
  last={id,promise}
  return promise
}
// Each entry is a zero-based ring index, height in decimetres and source.
// 1 = explicit OSM tag, 2 = municipal roof, 3 = modeled height,
// 4 = derived from levels. Runway filters and geometry caps are applied next.
export function applyHeights46(data,tiles,key){
  const rows=tiles?.[key],buildings=data?.buildings
  if(!Array.isArray(buildings)||!Array.isArray(rows)||rows.length%3||rows.length>3*buildings.length)return 0
  let updated=0
  for(let i=0;i<rows.length;i+=3){
    const j=rows[i],dm=rows[i+1],source=rows[i+2]
    if(!Number.isInteger(j)||j<0||j>=buildings.length||!Number.isInteger(dm)||dm<25||dm>9000||
       !Number.isInteger(source)||source<1||source>4)continue
    const row=buildings[j],meta=row[6]
    if(!meta?.stream45||dm/10<=(meta.base||0)+1)continue
    if(source>=3&&((row[1]!==5&&row[1]!==0)||meta.base>0||dm>1000))continue
    row[1]=dm/10
    meta.heightSource46=source
    updated++
  }
  return updated
}
