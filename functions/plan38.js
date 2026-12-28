import {daily} from '../public/flight.js'
import {initial38,first38,register38,iso38} from '../public/rotation38.js'

// Draw once per UTC date. A player cannot supply the date, horizon or seed.
function entropy38(){
 const word=new Uint32Array(1)
 crypto.getRandomValues(word)
 return (word[0]&0x7fffffff)||1
}
export function choose38(date,previous,random=entropy38){
 const reference=daily(date,0)
 let candidate
 for(let i=0;i<120;i++){
   const salt=random()
   if(!Number.isInteger(salt)||salt<1||salt>0x7fffffff)throw Error('Invalid draw')
   const c=daily(date,salt)
   if(c.time==='Night'&&c.vis==='Fog'&&Math.abs(c.cross)>20)continue
   candidate=salt
   // Shuffle terrain-compatible options. Never repeat a whole flight.
   if(c.time===reference.time&&c.vis===reference.vis&&c.wet===reference.wet)continue
   if(previous.slice(-1).some(p=>p.time===c.time||p.objective===c.objective||
      (p.vis===c.vis&&p.wet===c.wet)))continue
   if(i<28&&previous.length>=2&&previous.at(-2).time===c.time)continue
   return salt
 }
 if(!candidate)throw Error('No playable draw')
 return candidate
}

export function dailyDesk38(sql,today,rng){
 sql.exec('CREATE TABLE IF NOT EXISTS weather38 (date TEXT PRIMARY KEY, draw INTEGER NOT NULL)')
 const end=iso38(today,3)
 const dates=new Map(sql.exec('SELECT date,draw FROM weather38 WHERE date BETWEEN ? AND ? ORDER BY date',iso38(today,-35),end).toArray().map(row=>[row.date,row.draw]))
 const previous=[]
 for(let i=-2;i<=3;i++){
   const date=iso38(today,i)
   if(date<first38){previous.push(daily(date,0));continue}
   let salt=dates.get(date)??initial38[date]
   if(!salt&&i<0)continue
   if(!salt)salt=choose38(date,previous,rng)
   if(!dates.has(date)){
     sql.exec('INSERT OR IGNORE INTO weather38(date,draw) VALUES (?,?)',date,salt)
     dates.set(date,salt)
   }
   previous.push(daily(date,salt))
 }
 const rows=[...dates.entries()].sort(([a],[b])=>a.localeCompare(b))
 if(!register38(rows))throw Error('Inconsistent weather schedule')
 return {utc:today,rows:rows.filter(([d])=>d>=iso38(today,-2)&&d<=end)}
}
