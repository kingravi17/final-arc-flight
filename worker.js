import { onRequest } from './functions/api.js'
import { journalAPI } from './functions/log.js'
import { nativeApi, eraseFlightHistory } from './functions/erase25.js'
import {gateway,harden} from './functions/guard29.js'
import {runAPI,forwardCountry40} from './functions/runs34.js'
import {day} from './public/flight.js'
import {dailyDesk38} from './functions/plan38.js'
import {assets39} from './functions/shelf39.js'
export {SceneryShelf} from './functions/shelf39.js'
import schema from './schema.sql'

export class FlightBoard {
  constructor(ctx) {
    const sql = ctx.storage.sql
    this.sql = sql
    this.atomic = fn => ctx.storage.transactionSync(fn)
    sql.exec(schema)
    this.db = {
      prepare(query) {
        return {
          bind(...args) {
            const exec = () => sql.exec(query, ...args)
            return {
              run() {
                exec()
                return {
                  meta: { changes: sql.exec('SELECT changes() as n').one().n },
                }
              },
              first: () => exec().toArray()[0],
              all: () => ({ results: exec().toArray() }),
            }
          },
        }
      },
      batch: (statements) => statements.map((s) => s.all()),
    }
  }
  fetch(request) {
    const outlook=new URL(request.url).pathname==='/api/outlook'
    if(outlook&&request.method!=='GET')return new Response(null,{status:405})
    const today=day()
    if(this.outlook?.utc!==today){
      this.outlook=this.atomic(()=>dailyDesk38(this.sql,today))
    }
    if(outlook)return Response.json(this.outlook)
    if (new URL(request.url).pathname === '/api/runs')return runAPI(request,this.sql,this.atomic)
    if (new URL(request.url).pathname === '/api/erase')
      return eraseFlightHistory(request,this.sql,this.atomic)
    if (new URL(request.url).pathname === '/api/log')
      return journalAPI(request, this.sql)
    return onRequest({ request, env: { DB: this.db } })
  }
}

export default {
  async scheduled(event,env) {
    await env.SCORES.getByName('global').fetch('https://internal/api/outlook').then(r=>r.json())
  },
  async fetch(request, env, ctx) {
    const path=new URL(request.url).pathname
    const forecast=()=>env.SCORES.getByName('global').fetch('https://internal/api/outlook').then(r=>r.json())
    if(path==='/api/publish39'||path.startsWith('/scenery/'))return assets39(request,env,ctx,forecast)
    if(path==='/api/outlook'&&request.method==='GET'){
      return harden(await nativeApi(request,()=>gateway(request,async()=>{
        const list=key=>env.SCENERY.getByName(key).fetch('https://internal/list').then(r=>r.json()).catch(()=>[])
        const [plan,legacy,cloud]=await Promise.all([forecast(),list('packs'),list('cloud40')])
        // Keep all earlier, content-addressed links working. An announced flight's
        // UTC draw remains locked even when its first cloud build becomes available.
        const index=new Map([...legacy,...cloud].map(p=>[p.date,p]))
        const packs=Array.from(index.values()).sort((a,b)=>a.date.localeCompare(b.date))
        return Response.json({...plan,packs,cloudDates:cloud.map(p=>p.date)})
      })))
    }

    if (!['/api', '/api/outlook', '/api/log', '/api/erase', '/api/runs'].includes(new URL(request.url).pathname))
      return env.ASSETS.fetch(request)
    return harden(await nativeApi(request, () => gateway(request, bounded => {
      if(path==='/api/runs'&&request.method==='POST')forwardCountry40(bounded,request.cf)
      return env.SCORES.getByName('global').fetch(bounded)
    })))
  },
}
