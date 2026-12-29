"""Build versioned z14 OpenFreeMap releases for offline city/approach coverage.
© OpenStreetMap contributors, ODbL 1.0. OpenMapTiles schema, CC BY.
No game clients or private credentials required.
"""
import concurrent.futures, gzip, json, sys, subprocess, time
from urllib.request import urlopen,Request
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SNAP='20261227_080001_pt'
# Baseline includes one historical alignment retained from an older release.
LEGACY={'11719-6539'}
EXTRA_LIMIT=23_950_000  # Leave space for the manifest and test changes.
def coordinates(extensions=False):
    js="""
import {offsets45} from './public/metroOffsets45.js'
import {metro45} from './public/metro45.js'
import {tile45} from './public/tiles45.js'
import {registration44} from './public/twin44.js'
import fs from 'node:fs'
import ports from './public/ports.js'
const out={},spawns={}
for(const {id} of ports){
 const {default:site}=await import('./public/site-'+id+'.js')
 const {source}=JSON.parse(fs.readFileSync('public/twin44-'+id+'.json'))
 const m={...site,survey44:{registration:registration44(source)}}
 const list=new Set(),{x,z}=metro45(m)
 function collect(u,v,r=0){
   const t=tile45(m,u,v)
   for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)list.add((t.x+i)+'-'+(t.y+j))
 }
 collect(x,z,1)
 // Include the direct route from the city spawn to the start of final.
 const [dx,dz]=offsets45[id],X=x+dx,Z=z-640+dz
 spawns[id]={m,x:X,z:Z}
 const range=Math.hypot(X,Z+4550)
 for(let step=0;step<=range;step+=280){
   const mix=1-step/range
   for(const side of [-975,0,975]){
     collect(X*mix+side*(Z+4550)/range,(Z+4550)*mix-4550-side*X/range)
   }
 }
 for(const a of [-4550,-3350,-2000,0,1800,3600])collect(0,a)
 for(const u of [-1750,1750])for(const v of [-4100,-2100,1500])collect(u,v)
 out[id]=[...list]
}
// Keep the release reproducible. The old entry at 11719-6539 was retained
// from an earlier registration. Use this fixed base, not an expanding copy of
// the output directory when deciding which two forward districts are new.
const base=new Set([...LEGACY45,...Object.values(out).flat()])
const extra={}
for(const [id,{m,x,z}] of Object.entries(spawns)){
 const keys=extra[id]=[]
 function district(d){
   const t=tile45(m,x,z+d)
   return t.x+'-'+t.y
 }
 // In these cities the tile coordinates are monotonic along this flight.
 // Find the next boundary by bisection instead of stride sampling, which
 // can miss a sliver of coverage where the flight crosses a tile corner.
 let entry=0
 for(let hop=0;hop<64&&keys.length<2;hop++){
   const key=district(entry)
   if(!base.has(key))keys.push(key)
   let l=entry,r=l+4096
   for(let i=0;i<30;i++){
     const mid=(l+r)/2
     if(district(mid)===key)l=mid
     else r=mid
   }
   entry=r
 }
 if(keys.length!==2||keys[0]===keys[1])throw Error('No continuous extension for '+id)
}
console.log(JSON.stringify({out,extra}))
"""
    js=js.replace('LEGACY45',json.dumps(sorted(LEGACY)))
    info=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT))
    out,extra=info['out'],info['extra']
    for code,keys in extra.items():out[code].extend(keys)
    return (out,extra) if extensions else out
def get(name):
    x,y=map(int,name.split('-'))
    path=ROOT/'public'/('v45-'+name+'.bin')
    if path.exists():return path.stat().st_size
    for i in range(3):
        try:
            req=Request(f'https://tiles.openfreemap.org/planet/{SNAP}/14/{x}/{y}.pbf',
                headers={'User-Agent':'FinalArcFlight/33.9 (+https://github.com/kingravi17/final-arc-flight)','Accept-Encoding':'gzip'})
            with urlopen(req,timeout=15) as r:
                data=r.read(4194305)
            if data.startswith(b'\x1f\x8b'):data=gzip.decompress(data)
            if not (2<len(data)<=4194304 and data[0]==26): raise ValueError('Unexpected tile')
            encoded=gzip.compress(data,compresslevel=6,mtime=0)
            time.sleep(.19)
            return encoded
        except Exception as e:
            if i==2: print(name,str(e)[:80],flush=True)
            else:time.sleep(2*(i+1))
    return 0
if __name__=='__main__':
    coords,extra=coordinates(extensions=True)
    order=['HYD','SIN','SFO',*[id for id in coords if id not in ['HYD','SIN','SFO']]]
    forward={key for pair in extra.values() for key in pair}
    keys=list(dict.fromkeys(k for id in order for k in coords[id]))
    # Retain every previously published district when improving registration.
    keys+=sorted((LEGACY|{p.stem[4:] for p in (ROOT/'public').glob('v45-*-*.bin')})-set(keys))
    print('tiles',len(keys),flush=True)
    index={};size=0;extra_size=0;pending={}
    # Stage only the new forward cells. Never publish an incomplete extension.
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as w:
        for i,(key,result) in enumerate(zip(keys,w.map(get,keys))):
            if isinstance(result,bytes):
                n=len(result)
                if key in forward:pending[key]=result
                else:(ROOT/'public'/('v45-'+key+'.bin')).write_bytes(result)
            else:n=result
            if n:index[key]=n
            if key in forward:
                extra_size+=n
                if extra_size>EXTRA_LIMIT:sys.exit('Forward district allowance exceeded')
            size+=n
            if i%150==0: print(i,len(index),size,flush=True)
    if len(index)!=len(keys):sys.exit('Incomplete city release')
    for key,data in pending.items():
        (ROOT/'public'/('v45-'+key+'.bin')).write_bytes(data)
    print('Forward districts',len(forward),'compressed bytes',extra_size,flush=True)
    (ROOT/'public'/'coverage45.js').write_text('// © OpenStreetMap contributors, ODbL 1.0 via OpenFreeMap and OpenMapTiles.\nexport const snapshot45="'+SNAP+'"\nexport const coverage45=new Set("'+','.join(sorted(index))+'".split(","))\n',encoding='utf-8')
    print(len(index),size,flush=True)

