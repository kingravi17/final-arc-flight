"""Small, opt-in Overpass update for the airport sign layer. Python 3.10+.
Writes sanitized per-site cache files, never contacts a service during play.
"""
import argparse
import json
import math
import pathlib
import re
import time
import urllib.request
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent
HOST = 'https://overpass-api.de/api/interpreter'
HEADERS = {'User-Agent': 'FinalArcAirportScenery/1.0 (+https://final-arc-landing-7f3a.ravi-dypcoe.workers.dev)'}

def read_site(path):
    row = json.loads(path.read_text('utf-8-sig').removeprefix('export default ').strip().rstrip(';'))
    return {k: row[k] for k in ('id','lat','lon','ang')}

def bounds(s):
    c, t = math.cos(s['ang']), math.sin(s['ang'])
    lat, lon = s['lat'], s['lon']
    dy = (3200 * abs(t) + 5200 * abs(c)) / 111320
    dx = (3200 * abs(c) + 5200 * abs(t)) / (111320 * math.cos(math.radians(lat)))
    return [round(v, 6) for v in [lat-dy,lon-dx,lat+dy,lon+dx]]

def query(sites):
    q = '[out:json][timeout:32];('
    for site in sites:
        bb = ','.join(map(str, bounds(site)))
        q += f'nwr["advertising"="billboard"]({bb});node["information"="board"]({bb});'
    q += ');out center;'
    url = HOST + '?' + urllib.parse.urlencode({'data':q})
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=70) as response:
        result = json.loads(response.read())
    if 'remark' in result or 'elements' not in result:
        raise RuntimeError('Partial Overpass result rejected')
    return result

def number(value,kind):
    m = re.fullmatch(r'(\d+(?:\.\d+)?)' + (r'\s*m?' if kind=='width' else '°?'), str(value))
    if not m: return None
    n = float(m[1])
    if (kind=='width' and 0.5 <= n <= 30) or (kind=='direction' and n<=360): return n

def rows_for(s, data):
    south,west,north,east = bounds(s)
    rows = []
    for item in data['elements']:
        point = item.get('center',item)
        lat,lon = point.get('lat'),point.get('lon')
        tags = item.get('tags',{})
        if lat is None or lon is None or not (south <= lat <= north and west <= lon <= east): continue
        if tags.get('access') in ('private','no') or tags.get('indoor') == 'yes': continue
        if tags.get('advertising') == 'billboard': kind='billboard'
        elif tags.get('information') == 'board': kind='information'
        else: continue
        rows.append([lat,lon,number(tags.get('direction'),'direction'),number(tags.get('width'),'width'),kind])
    return {'id':s['id'],'asOf':data['osm3s']['timestamp_osm_base'][:10],'rows':rows}

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('cache',type=pathlib.Path)
    ap.add_argument('--airport',action='append',help='IATA, repeatable (default: all missing)')
    ap.add_argument('--refresh',action='store_true',help='refresh selected existing files as well')
    args=ap.parse_args()
    args.cache.mkdir(exist_ok=True, parents=True)
    sites = [read_site(p) for p in sorted((ROOT/'public').glob('site-???.js'))]
    selected = set(args.airport or [s['id'] for s in sites])
    if selected - {s['id'] for s in sites}: ap.error('Unknown airport')
    todo = [s for s in sites if s['id'] in selected and (args.refresh or not (args.cache/(s['id']+'.json')).exists())]
    for i in range(0,len(todo),6):
        if i: time.sleep(5)
        group = todo[i:i+6]
        data=query(group)
        for s in group:
            row=rows_for(s,data)
            cache=args.cache/(s['id']+'.json')
            tmp=cache.with_suffix('.tmp')
            tmp.write_text(json.dumps(row,separators=(',',':')),encoding='utf-8')
            tmp.replace(cache)
            print(s['id'], len(row['rows']), 'boards',sum(v[-1]=='billboard' for v in row['rows']), 'ads',flush=True)

if __name__=='__main__': main()
