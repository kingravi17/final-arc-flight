"""Prepare local north-up Sentinel-2 backgrounds for the metro practice packs.

From the project checkout with scenery39-requirements.txt available:
python -B cityphoto45.py <dedicated cache folder> [HYD ... | ALL] [--jobs 4]
The cache is separate from airport imagery. Downloaded assets are public
Copernicus true-colour and classification windows, with no access credentials.
"""
import argparse, concurrent.futures, hashlib, json, re, shutil, sys, tempfile, time
from pathlib import Path
from urllib.parse import urlencode
sys.dont_write_bytecode=True
import stage38
import aerial38
from PIL import Image

PUBLIC=Path(__file__).resolve().parent/"public"
MANIFEST=PUBLIC/"imagery45.js"
PREFIX="// North-up city imagery. Contains modified Copernicus Sentinel data.\nexport const imagery45="
PRIORITY="HYD DEL SIN JFK SFO BOM DXB BLR LHR HKG CCU MAA HND SYD PNQ COK SEA LAX".split()

def sites():
    text=(PUBLIC/"metro45.js").read_text(encoding="utf-8")
    coords={code:dict(lat=float(lat),lon=float(lon),ang=0) for code,lat,lon in
            re.findall(r"\b([A-Z]{3}):\[(-?[.\d]+),(-?[.\d]+)\]",text)}
    if len(coords)!=36:raise ValueError("Unexpected city anchor count")
    return coords

def checksum(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def validate(code,point,record,photo):
    if not all(record.get(k)==v for k,v in point.items()):raise ValueError("Wrong city origin")
    if record['spanMetres']!=15360 or record['pixels']!=1536 or record['metresPerPixel']!=10:raise ValueError("Wrong image registration")
    if record['coverage']<.9998 or record['clearFraction']<.995 or record['approachClearFraction']<.999:raise ValueError("Coverage or cloud mask below threshold")
    if not record['contributors'] or not record['credit'].startswith('Contains modified Copernicus Sentinel data '):raise ValueError("Source provenance missing")
    if photo.is_symlink() or not photo.is_file() or checksum(photo)!=record['sha256']:raise ValueError("Image does not match source metadata")
    with Image.open(photo) as image:
        if image.size!=(1536,1536) or image.format!='WEBP':raise ValueError('Unexpected dimensions')
        image.load()

def archive(code,point,output,cache):
    """On tropical islands, search a longer period for exceptionally clear passes."""
    _,reverse=stage38.detail.shape(point)
    lat,lon=zip(*(reverse(x,z) for x in (-7680,7680) for z in (-7680,7680)))
    bbox=','.join(f'{v:.6f}' for v in (min(lon),min(lat),max(lon),max(lat)))
    query=urlencode({'collections':'sentinel-2-l2a','limit':100,'bbox':bbox,
                    'query':json.dumps({'eo:cloud_cover':{'lt':0.65}})})
    index=cache/(code+'-clear.json')
    search='https://earth-search.aws.element84.com/v1/search?'+query
    stage38.download(index,lambda p:p.write_bytes(stage38.detail.get(search)),
                     lambda p:bool(stage38.scene_options(stage38.read(p),point)),7)
    options=stage38.scene_options(stage38.read(index),point)
    return aerial38.project_registered(code,point,output,options)

def fetch(code,point,base,deep):
    root=base/code
    cache=root/'cache'
    output=root/'verified'
    for folder in (cache,output):folder.mkdir(parents=True,exist_ok=True)
    if deep:
        record=archive(code,point,output,cache)
    else:
        try:
            record=stage38.sentinel(code,point,output,cache)
        except ValueError:
            record=archive(code,point,output,cache)
    photo=output/f'aerial38-{code}.webp'
    validate(code,point,record,photo)
    record.update(size=record['spanMetres'],asset=f'metro45-{code}.webp')
    return record,photo

def persist(index):
    # Publish only assets that have passed all local checks. One writer.
    with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=PUBLIC,delete=False) as f:
        f.write(PREFIX+json.dumps(index,separators=(',',':'),sort_keys=True,allow_nan=False)+'\n')
    Path(f.name).replace(MANIFEST)

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("cache",type=Path)
    ap.add_argument("codes",nargs="*",default=['ALL'])
    ap.add_argument("--jobs",type=int,choices=range(1,7),default=4)
    ap.add_argument("--verify",action="store_true")
    ap.add_argument("--archive",action="store_true",help="Skip directly to the clearest available scenes")
    args=ap.parse_args()
    points=sites()
    queue=list(dict.fromkeys(PRIORITY+list(points))) if args.codes==['ALL'] else list(dict.fromkeys(args.codes))
    if not queue or any(code not in points for code in queue):raise ValueError("Unknown airport code")
    index=json.loads(MANIFEST.read_text(encoding='utf8').removeprefix(PREFIX)) if MANIFEST.exists() else {}
    if args.verify:
        for code in queue:
            if code not in index:raise ValueError("Missing "+code)
            record=index[code]
            if record["size"]!=15360 or record["asset"]!=f"metro45-{code}.webp":raise ValueError(code)
            validate(code,points[code],record,PUBLIC/record["asset"])
        print("Verified",len(queue),"city products")
        return
    cache=args.cache.resolve()
    if cache==PUBLIC or PUBLIC in cache.parents:raise ValueError("Choose a cache outside public/")
    if not MANIFEST.exists():persist(index)
    failures=[]
    start=time.monotonic()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        todo={pool.submit(fetch,k,points[k],cache,args.archive):k for k in queue}
        for result in concurrent.futures.as_completed(todo):
            code=todo[result]
            try:
                info,photo=result.result()
                with tempfile.NamedTemporaryFile(dir=PUBLIC,delete=False) as f,photo.open('rb') as src:
                    shutil.copyfileobj(src,f)
                Path(f.name).replace(PUBLIC/info['asset'])
                index[code]=info
                persist(index)
                print('READY',code,info['acquired'],len(info['contributors']),round(info['clearFraction'],5),photo.stat().st_size,round(time.monotonic()-start,1),flush=True)
            except Exception as exc:
                failures.append(code)
                print("SKIP",code,type(exc).__name__,str(exc)[:520],flush=True)
    print("Verified",len(index),"city products. Pending:",failures,flush=True)
    if failures:sys.exit(1)

if __name__=='__main__':main()
