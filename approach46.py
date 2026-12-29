"""Complete the bundled landing basemaps. Same alignment and cloud checks as the daily game."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, sys, shutil
import cityphoto45 as city
import aerial38

def build(site):
    try:
        where=aerial38.site(site)
        asset='approach46-'+site+'.webp'
        if asset in index:
            record=index[asset]
            city.validate(site,where,record,city.PUBLIC/asset)
        else:
            if site=='SXM':
                # Dry-season island coverage may need a second set of scenes.
                folder=cache/site
                where_data=folder/'cache'/'SXM-clear.json'
                if not where_data.exists():
                    try:city.fetch(site,where,cache,False)
                    except ValueError:pass
                options=city.stage38.scene_options(city.stage38.read(where_data),where)
                out=folder/'verified'
                out.mkdir(parents=True,exist_ok=True)
                record=aerial38.project_registered(site,where,out,options,limit=42)
                path=out/f'aerial38-{site}.webp'
                city.validate(site,where,record,path)
            else:
                record,path=city.fetch(site,where,cache,False)
            record['asset']=asset
            shutil.copyfile(path,city.PUBLIC/asset)
        print('PASS',site,record['acquired'],round(record['clearFraction'],5),flush=True)
        return asset,record
    except Exception as e:
        print('FAILED',site,str(e)[:165],flush=True)
        return None,None
if __name__=='__main__':
    cache=Path(sys.argv[1]).resolve()
    if cache==city.PUBLIC or city.PUBLIC in cache.parents: raise ValueError('Use a dedicated cache outside public/')
    target=city.PUBLIC/'approach46.json'
    index=json.loads(target.read_text()) if target.exists() else {}
    with ThreadPoolExecutor(4) as pool:
        for k,v in pool.map(build,[i for i in city.sites() if i not in ['HYD','ZRH','SFO']]):
            if k:index[k]=v
    target.write_text(json.dumps(index,separators=(',',':'),sort_keys=True),encoding='utf8')
    print('TOTAL',len(index),sum((city.PUBLIC/k).stat().st_size for k in index))
