import { onRequest } from './functions/api.js'
import { journalAPI } from './functions/log.js'
import { nativeApi, eraseFlightHistory } from './functions/erase25.js'
import {gateway,harden} from './functions/guard29.js'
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
    if (new URL(request.url).pathname === '/api/erase')
      return eraseFlightHistory(request,this.sql,this.atomic)
    if (new URL(request.url).pathname === '/api/log')
      return journalAPI(request, this.sql)
    return onRequest({ request, env: { DB: this.db } })
  }
}

export default {
  async fetch(request, env) {
    if (!['/api', '/api/log', '/api/erase'].includes(new URL(request.url).pathname))
      return env.ASSETS.fetch(request)
    return harden(await nativeApi(request, () => gateway(request, bounded => env.SCORES.getByName('global').fetch(bounded))))
  },
}
