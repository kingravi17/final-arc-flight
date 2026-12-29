# final-arc-gpu-material-46-20261229
"""GPU-synthesized periodic materials used directly by the Cycles render.
No input files or downloads. Set gpu=False for a low-sample preview.
"""
import torch as t
import time, hashlib, json
from PIL import Image
from pathlib import Path
from math import tau

def bake(folder,n=2048,gpu=True):
    started=time.monotonic()
    dev='cuda:0' if gpu else 'cpu'
    if gpu and not t.cuda.is_available():raise RuntimeError('GPU required')
    if not gpu:t.set_num_threads(3)
    t.manual_seed(460029)
    folder=Path(folder)
    folder.mkdir(exist_ok=True,parents=True)
    axis=(t.arange(n,device=dev)+.5)/n
    y,x=t.meshgrid(axis,axis,indexing='ij')
    def sat(x):return x.clamp(0,1)
    def mix(a,b,r):return a+(b-a)*r
    def ramp(a,b,v):
        q=sat((v-a)/(b-a))
        return q*q*(3-2*q)
    def noise(w,h=None,u=x,v=y):
        h=h or w
        a=t.randn((h,w),device=dev)
        X,Y=u*w,v*h
        i,j=X.floor().long(),Y.floor().long()
        dx,dy=ramp(0,1,X-i),ramp(0,1,Y-j)
        I,J=(i+1)%w,(j+1)%h
        i,j=i%w,j%h
        return mix(mix(a[j,i],a[j,I],dx),mix(a[J,i],a[J,I],dx),dy)
    def fractal(k,d=5,r=.6):
        return sum(noise(k*2**i)*r**i for i in range(d))
    def cell(k,u=x,v=y):
        return t.rand((k,k),device=dev)[(v*k).floor().long()%k,(u*k).floor().long()%k]
    def rgb(*args):return t.stack(args,dim=-1)
    def tint(a,b,r):return rgb(*[mix(a,b,sat(r)) for a,b in zip(a,b)])
    def scale(c,m):return c*m[...,None]
    def dist(x):return ((x+.5)%1-.5).abs()
    def crop():
        # Diffuse moisture downslope on a periodic DEM, carrying sediment
        # between adjacent cells. Eroded hollows admit dark live grass.
        rock=fractal(4,7)
        h=rock+fractal(64,4)*.085
        humidity=sat(.47+.23*fractal(8,4))
        for i in range(23):
            wet=h+.32*humidity
            flow=t.zeros_like(wet)
            for d in (0,1):
                for sign in (-1,1):
                    rate=t.minimum(humidity*.19,t.relu(wet-wet.roll(sign,d))*.29)
                    flow+=rate.roll(-sign,d)-rate
            h+=flow*.38
            humidity=sat(humidity+flow)
        seed=fractal(21,5)
        leaf=sat(.13+.26*seed+.85*humidity-.08*rock)
        color=tint((133,96,61),(85,126,57),leaf)
        color=mix(color,tint((87,83,45),(188,165,97),.59+.21*seed),(1-sat(leaf+.38-.19*fractal(6)))[...,None])
        shade=noise(873)
        relief=.42+.092*humidity+.074*seed+.023*shade
        for i in range(9):
            k=137+17*i
            u=x+noise(12)*.002
            v=y+noise(9)*.002
            a,b=u*k%1,v*k%1
            group=cell(k,u,v)
            lean=(group-.5)*.71+.18*noise(12)
            cut=ramp(.024,.29,b)*ramp(.98,.29,b)
            blade=ramp(.095*cut+.025,.012,dist(a-.5-group*.12-lean*b))*cut
            stem=tint((75,91,43),(208,187,117),.21+group*.77-.23*leaf)
            color=mix(color,stem,(blade*.91)[...,None])
            relief+=.161*blade
        return scale(color,1+.068*shade+.04*seed-.075*rock),sat(relief),sat(.73+.13*shade)
    def glazing():
        # Low-iron glass, differential tint, streaks and warped sky.
        shape=noise(8,6)
        bow=.034*shape+.013*noise(18)
        band=.5+.46*t.cos(tau*(y+bow*.21))
        sky=ramp(.23,1.42,fractal(4,6)+.37*shape)
        reflection=ramp(.08,.91,band+sky*.32)
        grime=t.relu(noise(170,7)+noise(390,7)*.55-.8)
        c=tint((26,44,56),(131,177,199),.14+.71*reflection+.072*shape+.09*sky)
        c=mix(c,tint((179,208,221),(232,233,226),.71+shape*.16),(.21*sky*reflection)[...,None])
        return scale(c,1-.047*grime+.022*noise(750)),sat(.5+bow+.017*grime),sat(.16+.032*shape+.055*grime)
    def stone(roof=False):
        grain=noise(1111)
        weather=fractal(7,6)
        pebble=noise(384)+.54*grain
        pits=ramp(1.24,1.67,pebble+noise(42)*.32)
        vein=fractal(4,6)
        band=ramp(.25,.019,abs(vein+.051*noise(70)))
        streak=noise(268,22)+noise(77,6)
        if roof:
            d=t.minimum(dist(x*6),dist(y*4)*1.5)
            groove=ramp(.009,.003,d)
            c=tint((105,111,113),(177,171,155),.55+.116*weather+.23*cell(8))
            stains=ramp(.34,1.04,vein-.2*noise(41))*.32
            c=mix(c,tint((64,62,51),(96,104,78),.5+.23*vein),stains[...,None])
            h=.56+.036*grain-.246*groove-.09*pits
            return scale(c,1+.087*pebble-.26*groove-.13*pits+.05*weather),sat(h),sat(.74+.08*grain-.19*stains)
        c=tint((164,157,141),(226,225,214),.51+.14*weather+.07*vein)
        h=.55+.063*pebble+.025*weather-.254*pits-.02*band
        return scale(c,1+.037*grain-.025*streak-.14*pits-.052*band),sat(h),sat(.68+.09*pebble+.06*streak)
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((glazing,stone,crop,lambda:stone(True))):
        color,h,r=fn()
        # Bake periodic horizon contrast. The green and blue channels drive
        # direct displacement and specular width on the Cycles materials.
        occ=t.zeros_like(h)
        for shift in (1,3,9,27):
            for d in (0,1):
                occ+=t.relu(h.roll(shift,d)-h)+t.relu(h.roll(-shift,d)-h)
        color=scale(color,(1-.113*occ).clamp(.61,1.))
        for image,raw in [(a,color),(b,rgb(sat(1-.17*occ),h,r)*255)]:
            assert t.isfinite(raw).all()
            tile=Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy())
            image.paste(tile,(i%2*n,i//2*n))
    report={'version':'46.1','device':dev,'gpu':gpu,'source_size':n,'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    for image,name,q in [(a,'fields46.webp',92),(b,'relief46.webp',87)]:
        f=folder/name
        image.save(f,quality=q,method=4)
        report['files'][name]=hashlib.sha256(f.read_bytes()).hexdigest()
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt46.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
