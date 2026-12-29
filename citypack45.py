"""Build versioned z14 OpenFreeMap releases for offline city/approach coverage.
© OpenStreetMap contributors, ODbL 1.0. OpenMapTiles schema, CC BY.
No game clients or private credentials required.
"""
import concurrent.futures, gzip, json, sys, subprocess, time
from urllib.request import urlopen,Request
from pathlib import Path
ROOT=Path(__file__).resolve().parent
SNAP='20261227_080001_pt'
def coordinates():
    js="""
import {offsets45} from './public/metroOffsets45.js'
import {metro45} from './public/metro45.js'
import {tile45} from './public/tiles45.js'
import {registration44} from './public/twin44.js'
import fs from 'node:fs'
import ports from './public/ports.js'
const out={}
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
console.log(JSON.stringify(out))
"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT))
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
            path.write_bytes(gzip.compress(data,compresslevel=6,mtime=0))
            time.sleep(.19)
            return path.stat().st_size
        except Exception as e:
            if i==2: print(name,str(e)[:80],flush=True)
            else:time.sleep(2*(i+1))
    return 0
if __name__=='__main__':
    coords=coordinates()
    order=['HYD','SIN','JFK','BOM',*[id for id in coords if id not in ['HYD','SIN','JFK','BOM']]]
    keys=list(dict.fromkeys(k for id in order for k in coords[id]))
    print('tiles',len(keys),flush=True)
    index={};size=0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as w:
        for i,(key,n) in enumerate(zip(keys,w.map(get,keys))):
            if n:index[key]=n
            size+=n
            if i%40==0: print(i,len(index),size,flush=True)
    if len(index)!=len(keys):sys.exit('Incomplete city release')
    (ROOT/'public'/'coverage45.js').write_text('// © OpenStreetMap contributors, ODbL 1.0 via OpenFreeMap and OpenMapTiles.\nexport const snapshot45="'+SNAP+'"\nexport const coverage45=new Set("'+','.join(sorted(index))+'".split(","))\n',encoding='utf-8')
    print(len(index),size,flush=True)

