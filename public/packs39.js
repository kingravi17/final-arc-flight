// A release is data only. The game loads it under the same origin by immutable ID.
import {salt38} from './rotation38.js'
const byCode=new Map()
export const validInfo39=p=>p&&/^[0-9a-f]{64}$/.test(p.id)&&/^[A-Z]{3}$/.test(p.airport)&&
  /^20\d\d-\d\d-\d\d$/.test(p.date)&&Number.isInteger(p.draw)&&p.draw>0&&p.draw<=2147483647&&
  Number.isInteger(p.count)&&p.count>0&&p.count<=4000&&Number.isInteger(p.year)&&p.year>=2015&&p.year<=2099
export function registerPacks39(packs){
 if(!Array.isArray(packs)||packs.length>6)return false
 for(const item of packs){
  if(!validInfo39(item)||salt38(item.date)!==item.draw)return false
 }
 for(const {airport,date,draw,year,count,id} of packs){
  const current=byCode.get(airport)
  if(!current||date>=current.date)byCode.set(airport,{airport,date,draw,year,count,id})
 }
 return true
}
export const pack39=airport=>byCode.get(airport)
export const asset39=(p,name)=>'./scenery/'+p.date+'/'+p.id+'/'+name
export function movie39(c){
 const p=pack39(c.a.id)
 return p?.date===c.date&&p.draw===salt38(c.date)?p:null
}
export async function fetchSurvey39(p){
 const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),9000)
 try{
  const r=await fetch(asset39(p,'map.json'),{credentials:'omit',signal:ctl.signal})
  if(!r.ok)return null
  const data=await r.json()
  return data.id===p.airport&&data.buildings?.length===p.count&&data.source?.alignment?.runway?data:null
 }catch{return null}
 finally{clearTimeout(t)}
}
