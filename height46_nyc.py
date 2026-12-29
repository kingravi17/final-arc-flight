"""NYC OTI BUILDING roof data from NYC Open Data, no API key required."""
import urllib.request, urllib.parse, json
from height46 import CACHE, USER
URL='https://data.cityofnewyork.us/resource/5zhs-2jue.json'
if __name__=='__main__':
    for i in range(10):
        file=CACHE/f'nyc{i}.json'
        if not file.exists():
            q={'$select':'the_geom,height_roof,objectid,geom_source',
               '$where':'height_roof > 0 AND within_box(the_geom,40.743,-74.043,40.685,-73.969)',
               '$limit':5000,'$offset':i*5000,'$order':'objectid'}
            req=urllib.request.Request(URL+'?'+urllib.parse.urlencode(q),headers={'User-Agent':USER})
            body=urllib.request.urlopen(req,timeout=55).read()
            if not isinstance(json.loads(body),list):raise ValueError('Expected geometry rows')
            file.write_bytes(body)
        size=len(json.loads(file.read_bytes()))
        print(i,size,flush=True)
        if size<5000:break
