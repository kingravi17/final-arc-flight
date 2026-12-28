import {rankable,averageEligible,describe,makeRun,rules,edition,totals} from './runs34.js'
import {codes} from './board.js'
import {point} from './recorder.js'
import {bounds} from './records.js'
import {day} from './flight.js'

const archive='arc-run34:'
const endpoint='/api/runs'
export {rankable}
const options={credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'}
function openDatabase(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('final-arc-runs34',2)
    req.onupgradeneeded=e=>{
      const s=e.oldVersion?req.transaction.objectStore('runs'):req.result.createObjectStore('runs',{keyPath:'receipt'})
      if(!s.indexNames.contains('delivery'))s.createIndex('delivery','delivery')
    }
    req.onsuccess=()=>{
      req.result.onversionchange=()=>req.result.close()
      resolve(req.result)
    }
    req.onerror=req.onblocked=()=>reject()
  }).catch(()=>null)
}
// Serial writes prevent a late checkpoint or upload response replacing a final
// result. Fall back to per-flight keys, then memory in restricted webviews.
export function runStore(){
  const db=openDatabase(),memory=new Map()
  let chain=Promise.resolve()
  const transact=async fn=>{
    const d=await db
    if(!d)throw Error()
    return new Promise((resolve,reject)=>{
      const tx=d.transaction('runs','readwrite')
      const request=fn(tx.objectStore('runs'))
      tx.oncomplete=()=>resolve(request.result)
      tx.onabort=tx.onerror=reject
    })
  }
  function put(r){
    const snapshot=JSON.stringify(r),copy=JSON.parse(snapshot),key=archive+r.receipt
    chain=chain.then(async()=>{
      try{await transact(s=>s.put(copy));try{localStorage.removeItem(key)}catch{};memory.delete(key);return}catch{}
      try{localStorage.setItem(key,snapshot);memory.delete(key)}catch{memory.set(key,copy)}
    })
    return chain
  }
  async function list(pending=false){
    await chain
    const merged=new Map()
    try{for(const r of await transact(s=>pending?s.index('delivery').getAll('pending'):s.getAll()))merged.set(r.receipt,r)}catch{}
    try{for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(key?.startsWith(archive)){const r=JSON.parse(localStorage.getItem(key));merged.set(r.receipt,r)}
    }}catch{}
    for(const r of memory.values())merged.set(r.receipt,r)
    return [...merged.values()].filter(r=>r.rules===rules&&r.version===edition).sort((a,b)=>b.stamp-a.stamp)
  }
  return {put,list,pending:()=>list(true),temporary:()=>memory.size>0}
}
function packet(row){
  const {track,post,delivery,rank,automatic,...run}=row
  return {...run,...post}
}
// The server never returns the country of an individual connection. Offline
// groups therefore use only the flags explicitly attached to local names.
function localName(r){
  const p=r.post
  return ['named','device'].includes(p?.scope)&&p.consent===true&&codes.includes(p.country)&&
    typeof p.name==='string'&&p.name.trim()&&!/^anonymous$/i.test(p.name)&&
    !['erased','cancelled','rejected','closed'].includes(r.delivery)?p:null
}
function binary(a,b){
  const left=[...a],right=[...b]
  for(let i=0;i<Math.min(left.length,right.length);i++){
    const order=left[i].codePointAt(0)-right[i].codePointAt(0)
    if(order)return order
  }
  return left.length-right.length
}
function averages(flights,by,sort){
  const countries=by==='country',groups=new Map()
  for(const r of flights){
    const p=localName(r)
    if(!p||!averageEligible(r)||(!rankable(r)&&(!p.averageConsent||!(r.seconds>0))))continue
    const name=countries?null:p.name,country=p.country,key=country+'|'+(name||'')
    if(!groups.has(key))groups.set(key,{country,name,total:0,attempts:0,best:0})
    const entry=groups.get(key)
    entry.attempts++
    entry.total+=r.score
    entry.best=Math.max(entry.best,r.score)
  }
  const byTotal=countries&&sort!=='average'
  return [...groups.values()].filter(r=>r.total>0)
    .map(r=>({...r,average:r.total/r.attempts}))
    .sort((a,b)=>(byTotal?b.total-a.total:0)||b.average-a.average||b.best-a.best||
      b.attempts-a.attempts||binary(a.name||'',b.name||'')||binary(a.country,b.country))
    .slice(0,50)
}
export function localBoard34(list,{date=day(),period='day',mission='',seed,group:by,sort}={}){
  const [from,to]=bounds(period,date)
  const group=list.filter(r=>r.date>=from&&r.date<=to&&(!mission||r.id===mission||
    (mission==='daily'&&r.id.startsWith('daily-')))&&(seed==null||+seed===r.seed))
    .map(r=>r.outcome==='crash'?{...r,score:0,rank:null}:r.rank&&!rankable(r)?{...r,rank:null}:r)
  const history=new Map()
  for(const r of group){
    const key=r.id+'/'+r.date+'/'+r.seed
    if(!history.has(key))history.set(key,[])
    history.get(key).push(r)
  }
  const grouped=by==='name'||by==='country'
  const rows=grouped?averages(group,by,sort):group.filter(rankable).sort((a,b)=>b.score-a.score||a.seconds-b.seconds||a.stamp-b.stamp)
    .slice(0,50).map(r=>{
      const p=localName(r)
      return {id:r.id,date:r.date,score:r.score,seconds:r.seconds,country:p?.country,name:p?.name||'Anonymous'}
    })
  return {...totals(group),local:true,rows,...(grouped?{group:by}:{}),attemptsList:group,catalog:[...new Set(list.map(r=>r.id))],
    history:[...history.values()].map(a=>({date:a[0].date,id:a[0].id,seed:a[0].seed,...totals(a)}))}
}
export function ledger(uid,get,save,store=runStore(),events=window){
  const localOnly=globalThis.document?.documentElement?.hasAttribute?.('data-local')===true
  const prefs=()=>localOnly?{}:get('choice34')||{}
  const enabled=()=>prefs().stats===true
  let active,job,revoking=false,timer
  const sending=new Map()
  const allowed=r=>!r.automatic||enabled()&&(!r.post?.path||prefs().paths)&&(!r.post?.countryConsent||prefs().country===true)&&
    (r.post?.scope!=='anonymous'||prefs().board)
  function send(r){
    if(sending.has(r.receipt))return sending.get(r.receipt)
    if(localOnly||!r.post||r.post.scope==='device'||r.delivery!=='pending'||!allowed(r)||revoking)return
    const task=(async()=>{
      try{
        const res=await fetch(endpoint,{...options,method:'POST',keepalive:true,
          body:JSON.stringify(packet(r)),signal:AbortSignal.timeout?.(10000)})
        if(res.ok){
          const data=await res.json()
          if(!data.ok)return
          r.delivery='sent';r.rank=rankable(r)&&Number.isInteger(data.rank)&&data.rank>0?data.rank:null
        }else if([400,409,410,413].includes(res.status))r.delivery=res.status===410?'closed':'rejected'
      }catch{}finally{
        await store.put(r)
        sending.delete(r.receipt)
        if(r.delivery==='pending'&&!revoking&&!timer)
          timer=setTimeout(()=>{timer=null;sync()},65000)
      }
    })()
    sending.set(r.receipt,task)
    return task
  }
  function sync(){
    if(localOnly||job||revoking)return job
    job=(async()=>{
      for(const r of await (store.pending?.()??store.list())){
        if(revoking)break
        if(r.delivery==='pending'&&r.post){
          if(!allowed(r))continue
          await send(r)
          if(r.delivery==='pending')break
        }
      }
    })().finally(()=>{job=null})
    return job
  }
  async function change(next){
    revoking=true
    save('choice34',next)
    await Promise.allSettled([...sending.values(),job])
    for(const r of await store.list())if(r.delivery==='pending'&&!allowed(r)){
      delete r.post;r.delivery='cancelled';await store.put(r)
    }
    revoking=false
    sync()
  }
  async function erase(){
    revoking=true
    save('choice34',{})
    try{
      await Promise.allSettled([...sending.values(),job])
      for(const r of await store.list())if(r.delivery&&r.delivery!=='erased'){
        if(r.delivery==='pending'){r.delivery='cancelled';await store.put(r)}
        const res=await fetch(endpoint,{...options,method:'DELETE',headers:{'X-Arc-Erase':r.receipt}})
        if(!res.ok||!(await res.json()).ok)throw Error('Reconnect and retry removal.')
        delete r.post;delete r.rank;r.delivery='erased';await store.put(r)
      }
    }finally{revoking=false}
  }
  function begin(c,f){
    const header={...describe(c),receipt:uid()},opt={...prefs()}
    const track=[]
    let finished=false,last=-10,spacing=1,checkpointAt=0
    function sample(force=false){
      if(finished)return
      if(f.t-last>=spacing||force||f.done){
        const p=point(c,f)
        if(f.joined)p[0]=Math.round((f.t-f.joined)*100)/100
        if(track.length>=124){
          const short=track.filter((_,i)=>i%2===0)
          track.splice(0,track.length,...short);spacing*=2
        }
        if(!track.length||p[0]>track.at(-1)[0])track.push(p)
        last=f.t
      }
      if(f.done)end()
    }
    function checkpoint(force=false){
      if(finished)return
      if(f.done)return end()
      if(!force&&f.t<checkpointAt)return
      checkpointAt=f.t+Math.max(12,spacing*3)
      // A tab killed between checkpoints will still have a no-result record.
      store.put({...makeRun(header,c,f),track})
    }
    function end(){
      if(finished)return
      finished=true;active=null
      const row={...makeRun(header,c,f),track}
      f.logScore=row.score
      f.run34=row
      if(opt.stats&&enabled()){
        row.automatic=true
        row.post={scope:opt.board&&prefs().board&&rankable(row)&&row.date===day()?'anonymous':'stats'}
        if(opt.country===true&&prefs().country===true&&averageEligible(row)&&row.seconds>0)row.post.countryConsent=true
        if(opt.paths&&prefs().paths)row.post.path=track
        row.delivery='pending'
      }
      store.put(row)
      if(row.post)send(row)
    }
    active={checkpoint,end}
    sample();checkpoint(true)
    return {sample:()=>sample(),checkpoint:()=>checkpoint(),pause:()=>checkpoint(true),end}
  }
  async function publish(row,name='',country='',consent=false,averageConsent=false,countryConsent=false){
    if(!averageEligible(row)||row.post||row.delivery||row.date!==day()||revoking)return false
    const zero=!rankable(row)
    if(name&&(consent!==true||!codes.includes(country)||typeof name!=='string'||name.trim()!==name||
      !/^[\p{L}\d][\p{L}\p{M}\d ._'-]{0,17}$/u.test(name)||/^anonymous$/i.test(name)))return false
    if((localOnly&&!name)||zero&&(!(row.seconds>0)||(name?averageConsent!==true:countryConsent!==true)))return false
    row.post=name?{scope:localOnly?'device':'named',name,country,consent:true,...(zero?{averageConsent:true}:{})}:
      {scope:zero?'stats':'anonymous'}
    if(localOnly){
      row.delivery='device'
      await store.put(row)
      return true
    }
    if(countryConsent===true&&row.seconds>0)row.post.countryConsent=true
    row.delivery='pending'
    await store.put(row)
    await send(row)
    return true
  }
  async function query(q,device=false){
    if(!device&&!localOnly)try{
      const res=await fetch(endpoint+'?'+new URLSearchParams(q),{...options,signal:AbortSignal.timeout?.(5000)})
      if(res.ok){
        const d=await res.json()
        if(q.view==='radar'&&d.paths)return d
        if(d.rules===rules&&d.version===edition&&Array.isArray(d.rows)&&
           (!q.group||q.group==='runs'||d.group===q.group)){
          d.rows=d.rows.filter(r=>q.group&&q.group!=='runs'?r.average>0&&r.total>0:r.score>0)
          if(!(d.best>0))d.best=null
          return d
        }
      }
    }catch{}
    const d=localBoard34(await store.list(),q)
    if(q.view==='radar')d.paths=d.attemptsList.map(r=>({...r,path:r.track}))
    return d
  }
  events.addEventListener('pagehide',e=>e.persisted?active?.checkpoint(true):active?.end())
  events.addEventListener('online',sync)
  events.setTimeout(sync,1500)
  return {localOnly,begin,sync,change,erase,enabled,prefs,query,publish,send,list:store.list,temporary:store.temporary}
}
