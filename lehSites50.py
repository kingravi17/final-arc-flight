"""Sample approach houses for the Leh valley from Google Research Open
Buildings 2.5D Temporal, 2023-06. Coordinate convention matches frame45.
Run python lehSites50.py CACHE_DIR then node lehSites50.mjs CACHE_DIR.
Reuses the existing height46_raster fetcher. Extra dependency: scipy.
"""
import numpy as np
from scipy import ndimage as nd
from pathlib import Path
import sys,json
root=Path(sys.argv[1])
from height46_raster import sites,fetch
root.mkdir(parents=True,exist_ok=True)
sites['LEH']=(34.12194346076542,77.48412776892917)
fetch('LEH')
b=np.load(root/'LEH.npz')
h,p=b['height'],b['presence']
mask=(p>=.55)&(h>=2.3)
components,count=nd.label(mask)
data=[]
cs=.33017934886775885
sn=.9439182155151276
for i, bounds in enumerate(nd.find_objects(components),1):
 if bounds is None:continue
 j,k=bounds
 yy,xx=np.where(components[j,k]==i)
 if len(yy)<5: continue
 yy+=j.start;xx+=k.start
 peak=p[yy,xx].max()
 height=np.median(h[yy,xx])
 if peak<.76 or height<2.7 or height>18:continue
 e=(xx+.5-864)*4*np.cos(34.13130187988281*np.pi/180)/np.cos(34.12194346076542*np.pi/180);n=(864-yy-.5)*4
 x=e*cs-n*sn-315
 z=e*sn+n*cs-4560
 x0,z0=round(x.mean()),round(z.mean())
 if z0>-830 or z0< -7240 or not (-3000<=x0<=2050):continue
 m=np.stack([x-x0,z-z0],axis=-1)
 evs=np.linalg.eigh(np.cov(m.T))[1][:,1]
 angle=np.arctan2(evs[1],evs[0])%np.pi
 u,v=m @ evs,m @ np.array([-evs[1],evs[0]])
 w,d=np.ptp(u)+4,np.ptp(v)+4
 data.append([x0,z0,round(min(32,max(w,10))),round(min(25,max(d,7))),round(height*10),round(np.degrees(angle)),round(peak*100),len(m)])
(root/'sites.json').write_text(json.dumps(data), encoding='utf-8')
print(len(data),'potential building clusters')
