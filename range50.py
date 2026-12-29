"""Resample Mapzen Terrarium for the mountain horizon around each local airport.
Run python -B range50.py [private source cache]. Uses the same sources and
attribution as terrain46.py. Heights are approximations for scenery only.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import terrain46 as dem
import re,json,sys,math,numpy as np
from PIL import Image
PUBLIC=Path(__file__).parent/'public'
codes='IXL PBH INN KTM SEA CPT PNQ ZRH'.split()
def sample(code,dest):
    meta=json.loads((PUBLIC/f'site-{code}.js').read_text(encoding='utf8').split('export default ')[1].strip().rstrip(';'))
    la,lo,angle=meta['lat'],meta['lon'],meta['ang']
    x,z=np.meshgrid(np.arange(-160,161)*192,np.arange(-160,161)*192)
    lat=la+(z*math.cos(angle)-x*math.sin(angle))/111319.49
    lon=lo+(z*math.sin(angle)+x*math.cos(angle))/(111319.49*math.cos(math.radians(la)))
    u=(180+lon)/360*(2**18)-.5
    v=(1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)*(2**17)-.5
    x0,y0=int(u.min()//256),int(v.min()//256)
    w,h=int((u.max()+1)//256)+1-x0,int((v.max()+1)//256)+1-y0
    tiles=[(10,x+i,y+j) for i in range(w) for j in range(h) for x,y in [(x0,y0)]]
    field=np.zeros((h*256,w*256),dtype=np.float32)
    with ThreadPoolExecutor(3) as pool:
        for (k,a,b),p in zip(tiles,pool.map(lambda k:dem.fetch(k,dest),tiles)):
            with Image.open(p) as im: data=np.asarray(im.convert('RGB'),dtype=np.float32)
            ix,iy=(a-x0)*256,(b-y0)*256
            field[iy:iy+256,ix:ix+256]=data[:,:,0]*256+data[:,:,1]-32768+data[:,:,2]/256
    u-=x0*256
    v-=y0*256
    l,t=u.astype(int),v.astype(int)
    ax,ay=u-l,v-t
    height=(field[t,l]*(1-ax)+field[t,l+1]*ax)*(1-ay)+(field[t+1,l]*(1-ax)+field[t+1,l+1]*ax)*ay
    if height.max()>9000 or height[160,160]<-35:raise ValueError(code)
    print(code,len(tiles),round(height[160,160]),round(height.max()),flush=True)
    return np.maximum(0,np.rint(height)).astype('<u2').tobytes()
if __name__=='__main__':
    dest=Path(sys.argv[1])
    dest.mkdir(exist_ok=True,parents=True)
    for code in codes:
        try:
            result=sample(code,dest)
            (PUBLIC/f'range50-{code}.bin').write_bytes(result)
        except Exception as e:print(code,type(e).__name__,str(e)[:150],flush=True)

