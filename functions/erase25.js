// A removal needs possession of both the original browser identifier and a
// matching, unpublished flight receipt. Callsigns and scores cannot authorize it.
export function eraseFlightHistory(request, sql, atomic) {
  const reply=(ok,status)=>Response.json({ok},{status,headers:{'Cache-Control':'no-store'}})
  if(request.method!=='DELETE') return reply(false,405)
  const pilot=request.headers.get('X-Arc-Pilot')
  const receipt=(request.headers.get('X-Arc-Erase')||'').split(',')
  const valid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x)
  if(!valid(pilot)||receipt.length>16||!receipt.every(valid))return reply(false,400)
  return atomic(()=>{
    const list=receipt.map(()=>'?').join(',')
    const match=table=>sql.exec('SELECT 1 FROM '+table+' WHERE pilot=? AND attempt IN ('+list+') LIMIT 1',pilot,...receipt).toArray().length===1
    if(!match('journeys')&&!match('flights'))return reply(false,403)
    for(const table of ['journeys','flights','callsigns']) sql.exec('DELETE FROM '+table+' WHERE pilot=?',pilot)
    return reply(true,200)
  })
}

const allowed=new Set(['https://appassets.androidplatform.net','finalarc://localhost'])
export async function nativeApi(request, serve) {
  const origin=request.headers.get('Origin')
  if(!allowed.has(origin))return request.method==='OPTIONS'?new Response(null,{status:403}):serve()
  const res=request.method==='OPTIONS'?new Response(null,{status:204}):await serve()
  const headers=new Headers(res.headers)
  headers.set('Access-Control-Allow-Origin',origin)
  headers.append('Vary','Origin')
  headers.set('Access-Control-Allow-Headers','Content-Type, X-Arc-Pilot, X-Arc-Erase')
  headers.set('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS')
  return new Response(res.body,{status:res.status,headers})
}
