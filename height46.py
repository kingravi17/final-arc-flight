"""Fetch bounded height-tagged OSM buildings for city centres. No player data."""
from pathlib import Path
import re, json, time, math, urllib.parse, urllib.request, sys
ROOT=Path(__file__).resolve().parent
CACHE=Path(sys.argv[1]) if len(sys.argv)>1 else None
sites={code:(float(lat),float(lon)) for code,lat,lon in re.findall(r'\b([A-Z]{3}):\[([\d.-]+),([\d.-]+)\]',(ROOT/'public/metro45.js').read_text(encoding='utf-8'))}
USER='FinalArcScenery/1.2 (+https://github.com/kingravi17/final-arc-flight)'
def get(code):
    lat,lon=sites[code]
    d=3450/111319.49
    k=d/math.cos(math.radians(lat))
    box=','.join(f'{s:.6f}' for s in (lat-d,lon-k,lat+d,lon+k))
    query=f'[out:json][timeout:60];(wr["height"]["building"]({box});wr["height"]["building:part"]({box}););out geom;'
    path=CACHE/(code+'.json')
    if path.exists():return
    url='https://overpass-api.de/api/interpreter?'+urllib.parse.urlencode({'data':query})
    try:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':USER}),timeout=83) as r:
            obj=r.read(64*1024*1024)
        data=json.loads(obj)
        if 'remark' in data or not data.get('osm3s',{}).get('timestamp_osm_base'):raise ValueError(data.get('remark','no date'))
        path.with_suffix('.query').write_text(query,encoding='ascii')
        path.with_suffix('.part').write_bytes(obj)
        path.with_suffix('.part').replace(path)
        print(code,'records',len(data['elements']),len(obj),flush=True)
    except Exception as e:
        print('ERR',code,str(e)[:160],flush=True)
        time.sleep(30 if getattr(e,'code',None)==429 else 4)
    time.sleep(4)
if __name__=='__main__':
    if not CACHE or len(sys.argv)<3:raise SystemExit('python height46.py <cache folder> ALL | codes...')
    CACHE.mkdir(parents=True,exist_ok=True)
    order='HYD BOM DXB SIN JFK DEL BLR CCU LHR SFO MAA JAI INN HKG COK'.split()
    targets=order+[s for s in sites if s not in order] if sys.argv[2:] == ['ALL'] else sys.argv[2:]
    for code in targets:
        if code not in sites:raise ValueError(code)
        get(code)
    missing=[c for c in targets if not (CACHE/(c+'.json')).exists()]
    if missing:raise SystemExit('Retry missing extracts later: '+' '.join(missing))
