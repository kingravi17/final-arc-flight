# final-arc-gpu-material-47-20261229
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
    t.manual_seed(470029)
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
    def plaster():
        # Lime render with channels of water staining and spalled aggregate.
        knap=noise(1197)
        grit=noise(377)+.64*knap
        soiling=fractal(6,7)
        runs=ramp(.05,1.7,noise(174,9)+.6*noise(480,27)+.42*noise(38,6))
        chips=ramp(1.39,1.71,grit+.46*soiling+.32*noise(64))
        dust=ramp(.13,1.86,.68*soiling+runs)
        c=tint((226,222,204),(154,133,111),.18+.66*dust+.13*runs)
        c=mix(c,tint((108,107,94),(160,149,133),.47+.21*knap),(.78*chips)[...,None])
        return scale(c,1+.044*grit-.04*runs),sat(.56+.048*grit-.22*chips-.026*dust),sat(.61+.17*dust+.147*knap)
    def clay():
        u=x*74
        v=y*49
        tone=cell(74,x,(v.floor()+.5)/49)
        cap=ramp(.028,.002,dist(v))
        dust=fractal(7,6)
        wave=t.cos(u*tau)
        grit=noise(986)
        mildew=ramp(.48,1.68,noise(122,39)+dust*.41)
        c=tint((126,69,41),(207,126,79),.18+.67*tone+.07*dust)
        c=mix(c,tint((64,59,45),(101,101,70),.62+.18*grit),(.38*mildew)[...,None])
        h=.4+.087*wave-.27*cap+.12*(v%1)+.029*grit
        return scale(c,1+.077*wave-.33*cap+.063*grit+.032*dust),sat(h),sat(.68+.064*grit+.12*mildew)
    def asphalt():
        # Aggregate in a bituminous matrix, interrupted by warped cold joints,
        # shallow repairs and networks of discontinuous branching stress cracks.
        grit=noise(1820)
        stone=noise(967)+.49*grit
        gravel=ramp(.58,1.32,stone+noise(385)*.26)
        ageing=fractal(7,6)
        binder=fractal(83,4)
        c=tint((61,65,68),(107,108,106),.54+.13*ageing+.091*binder)
        c=mix(c,tint((109,106,97),(192,185,176),.5+.27*noise(1222)),(.55*gravel)[...,None])
        h=.49+.087*stone+.084*gravel+.036*binder
        distortion=noise(77)+noise(242)*.71+noise(741)*.4
        u=x+.0014*distortion
        v=y+.0014*(noise(48)+noise(115)*.62+noise(614)*.36)
        repairs=t.zeros_like(x)
        joints=t.zeros_like(x)
        for px,py,w,l in [(.26,.55,.093,.135),(.798,.13,.137,.083),(.846,.266,.079,.057),(.43,.91,.054,.034)]:
            side=t.maximum(dist(u-px)-w,dist(v-py)-l)
            repairs+=ramp(.0006,-.001,side)
            joints+=ramp(.0025,.0004,abs(side))
        # Distance to the two closest jittered Voronoi seeds, fragmented by noise.
        fissures=t.zeros_like(x)
        for k in [4,12]:
            a=x*k+.093*noise(16)+.026*noise(73)+.014*distortion
            b=y*k+.086*noise(11)+.031*noise(49)+.016*noise(247)
            f,g=a.floor(),b.floor()
            near=t.full_like(x,9.)
            second=near
            seeds=t.rand((2,k,k),device=dev)*.79+.105
            for i in [-1,0,1]:
                for j in [-1,0,1]:
                    ii,jj=(f+i).long()%k,(g+j).long()%k
                    d=(f+i+seeds[0,jj,ii]-a)**2+(g+j+seeds[1,jj,ii]-b)**2
                    second=t.minimum(t.maximum(near,d),second)
                    near=t.minimum(near,d)
            width=.014 if k==4 else .021
            fissures+=ramp(width,.001,second-near)*ramp(-.04,1.,noise(k*2)+.35*ageing+.32*noise(61))
        cuts=sat(fissures*(1-repairs)+joints*.82)
        c=scale(c,1+.09*grit+.034*noise(40)-.156*repairs-.46*cuts)
        return c,sat(h+.049*repairs-.26*cuts),sat(.74+.12*grit-.093*repairs-.067*gravel)
    def chlorophyll():
        # Fine pigment variation across the entire crown. Individual leaves
        # are three-dimensional folded meshes lit separately by Cycles.
        branch=fractal(9,6)
        clump=noise(43)
        leaf=noise(186)
        grain=noise(794)
        veins=dist(x*286+.46*noise(64))
        wax=ramp(.1,.01,veins)
        c=tint((22,71,26),(143,175,63),.39+.162*branch+.13*clump+.096*leaf)
        return scale(c,1+.094*grain+.052*wax),sat(.49+.155*leaf+.081*grain+.09*wax),sat(.4+.13*grain+.097*leaf)
    a,b=[Image.new('RGB',(n*2,n*2)) for _ in range(2)]
    for i,fn in enumerate((plaster,clay,asphalt,chlorophyll)):
        color,h,r=fn()
        # Bake periodic horizon contrast. The green and blue channels drive
        # surface bump and specular width on the Cycles materials.
        occ=t.zeros_like(h)
        for shift in (1,3,9,27):
            for d in (0,1):
                occ+=t.relu(h.roll(shift,d)-h)+t.relu(h.roll(-shift,d)-h)
        color=scale(color,(1-.113*occ).clamp(.61,1.))
        for image,raw in [(a,color),(b,rgb(sat(1-.17*occ),h,r)*255)]:
            assert t.isfinite(raw).all()
            tile=Image.fromarray(raw.clamp(0,255).round().byte().cpu().numpy())
            image.paste(tile,(i%2*n,i//2*n))
    report={'version':'47.1','device':dev,'gpu':gpu,'source_size':n,'device_name':t.cuda.get_device_name() if gpu else 'CPU','files':{}}
    for image,name,q in [(a,'fields47.webp',92),(b,'relief47.webp',87)]:
        f=folder/name
        image.save(f,quality=q,method=4)
        report['files'][name]=hashlib.sha256(f.read_bytes()).hexdigest()
    report['elapsed']=round(time.monotonic()-started,2)
    (folder/'receipt47.json').write_text(json.dumps(report,indent=2))
    return report

if __name__=='__main__':
    bake('/kaggle/working')
