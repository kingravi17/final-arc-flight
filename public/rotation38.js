// The initial three draws ship with the offline game. Future draws are made
// once on the server and cached by date. No player identifiers or local RNG.
export const first38='2026-12-29'
export const initial38=Object.freeze({
  "2026-12-29": 1267313832,
  "2026-12-30": 92470530,
  "2026-12-31": 1266568979
})
const locked=new Map(Object.entries(initial38))
export const salt38=date=>locked.get(date)??0
export function register38(rows){
 if(!Array.isArray(rows)||rows.length>64)return false
 const incoming=new Map()
 for(const row of rows){
   if(!Array.isArray(row)||row.length!==2)return false
   const [date,salt]=row
   if(typeof date!=='string'||date<first38||!/^20\d\d-\d\d-\d\d$/.test(date)||
     !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||
     !Number.isInteger(salt)||salt<1||salt>0x7fffffff||incoming.has(date)||
     (locked.has(date)&&locked.get(date)!==salt))return false
   incoming.set(date,salt)
 }
 for(const [date,value] of incoming)locked.set(date,value)
 return true
}
export const iso38=(date,offset)=>new Date(Date.parse(date)+offset*86400000).toISOString().slice(0,10)
