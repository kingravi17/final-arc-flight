// Enforce byte limits even if a client streams the body without a size header.
export async function readBounded(request,max) {
  const n=request.headers.get('content-length')
  if(n!==null && (!/^\d+$/.test(n)||Number(n)>max))return null
  if(!request.body)return new Uint8Array()
  const reader=request.body.getReader()
  const out=new Uint8Array(max)
  let size=0
  try {
    for(;;){
      const {value,done}=await reader.read()
      if(done)return out.subarray(0,size)
      if(value.byteLength>max-size){
        reader.cancel().catch(()=>{})
        return null
      }
      out.set(value,size)
      size+=value.byteLength
    }
  } finally { reader.releaseLock() }
}

// Keep opaque IDs out of URLs and reject malformed device headers before
// ranking or reading stored attempts. Empty identifiers mean public results.
export function validIdentity(request,query) {
  const id=request.headers.get('X-Arc-Pilot')
  return !query.has('pilot') && !query.has('receipt') && !query.has('attempt') &&
    (!id || /^[a-f0-9]{32}$/.test(id))
}
const fail=status=>Response.json({error:'Request rejected'},{status,headers:{'Cache-Control':'no-store'}})
export async function gateway(request,forward) {
  const url=new URL(request.url)
  const origin=request.headers.get('Origin')
  const {pathname}=url
  if (!validIdentity(request,url.searchParams))return fail(400)
  const deletion=pathname==='/api/erase'||(pathname==='/api/runs'&&request.method==='DELETE')
  if (!['GET','POST','DELETE'].includes(request.method) || (request.method==='DELETE')!==deletion)
    return fail(405)
  if (request.method==='GET')return forward(request)
  if (origin && origin!==url.origin && origin!=='https://appassets.androidplatform.net' &&
    origin!=='finalarc://localhost')return fail(403)
  if (request.headers.has('content-encoding'))return fail(415)
  try{
    const body=await readBounded(request,deletion?0:pathname==='/api/runs'?14000:pathname==='/api/log'?10000:2048)
    if(body===null)return fail(413)
    const headers=new Headers(request.headers)
    headers.delete('content-length')
    headers.delete('transfer-encoding')
    return forward(new Request(url.href,{method:request.method,headers,body:deletion?null:body}))
  }catch{return fail(400)}
}
export function harden(response){
  const headers=new Headers(response.headers)
  headers.set('Cache-Control','no-store')
  headers.set('X-Content-Type-Options','nosniff')
  headers.set('Referrer-Policy','no-referrer')
  headers.set('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'")
  return new Response(response.body,{status:response.status,headers})
}
